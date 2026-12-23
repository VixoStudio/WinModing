use std::path::Path;
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tokio::io::{AsyncBufReadExt, AsyncRead, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::mpsc;

use crate::error::LauncherError;
use crate::launch::args::PlannedCommand;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogLine {
    pub instance_id: String,
    pub stream: String,
    pub line: String,
}

#[derive(Debug, Clone, Copy)]
pub struct LaunchExit {
    pub code: i32,
    /// True when the launcher stopped the process (manual Stop / delete / shutdown).
    pub stopped: bool,
}

struct RunningChild {
    launch_id: String,
    pid: u32,
    child: Child,
    /// Cached exit code once `try_wait` observed termination.
    exit: Option<i32>,
    stop_requested: bool,
}

impl RunningChild {
    fn refresh(&mut self) {
        if self.exit.is_some() {
            return;
        }
        match self.child.try_wait() {
            Ok(Some(status)) => self.exit = Some(status.code().unwrap_or(-1)),
            // Broken handle / vanished process — treat as gone.
            Err(_) => self.exit = Some(-1),
            Ok(None) => {}
        }
    }

    fn is_running(&mut self) -> bool {
        self.refresh();
        self.exit.is_none()
    }
}

/// Tracks every running Minecraft process. Several accounts may run the same
/// profile at once, so one instance can own multiple child processes keyed by
/// their unique `launch_id`.
#[derive(Clone, Default)]
pub struct RunningGames {
    inner: Arc<Mutex<std::collections::HashMap<String, Vec<RunningChild>>>>,
}

impl RunningGames {
    fn lock(&self) -> std::sync::MutexGuard<'_, std::collections::HashMap<String, Vec<RunningChild>>> {
        self.inner
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Update cached exit codes for every tracked process. Entries stay in the map
    /// until the owning watcher consumes the exit via `finish_launch`.
    pub fn reap(&self) {
        let mut map = self.lock();
        for children in map.values_mut() {
            for entry in children.iter_mut() {
                entry.refresh();
            }
        }
    }

    /// True when at least one live process is running for this profile.
    pub fn contains(&self, instance_id: &str) -> bool {
        let mut map = self.lock();
        map.get_mut(instance_id).is_some_and(|children| {
            children.iter_mut().any(|entry| entry.is_running())
        })
    }

    /// Number of live processes for this profile.
    pub fn count(&self, instance_id: &str) -> usize {
        let mut map = self.lock();
        let Some(children) = map.get_mut(instance_id) else {
            return 0;
        };
        let mut count = 0;
        for entry in children.iter_mut() {
            if entry.is_running() {
                count += 1;
            }
        }
        count
    }

    /// True when any tracked process (any profile) is still running.
    pub fn any_running(&self) -> bool {
        let mut map = self.lock();
        for children in map.values_mut() {
            for entry in children.iter_mut() {
                if entry.is_running() {
                    return true;
                }
            }
        }
        false
    }

    /// Map membership only (may include processes that exited but were not consumed yet).
    pub fn is_tracked(&self, instance_id: &str) -> bool {
        self.lock()
            .get(instance_id)
            .is_some_and(|children| !children.is_empty())
    }

    pub fn is_tracked_launch(&self, instance_id: &str, launch_id: &str) -> bool {
        self.lock()
            .get(instance_id)
            .is_some_and(|children| children.iter().any(|entry| entry.launch_id == launch_id))
    }

    /// Whether `launch_id` is the oldest live process of the profile. Used so
    /// playtime is counted once even when several accounts run together.
    pub fn is_primary(&self, instance_id: &str, launch_id: &str) -> bool {
        let mut map = self.lock();
        let Some(children) = map.get_mut(instance_id) else {
            return false;
        };
        for entry in children.iter_mut() {
            if entry.is_running() {
                return entry.launch_id == launch_id;
            }
        }
        false
    }

    /// PID of the oldest live process of the profile (for Discord presence handoff).
    pub fn first_pid(&self, instance_id: &str) -> Option<u32> {
        let mut map = self.lock();
        let children = map.get_mut(instance_id)?;
        for entry in children.iter_mut() {
            if entry.is_running() {
                return Some(entry.pid);
            }
        }
        None
    }

    /// Ask every live process of the profile to terminate. Entries stay tracked so
    /// their watchers can report the stop and run the post-exit hook exactly once.
    pub async fn stop(&self, instance_id: &str) -> Result<(), LauncherError> {
        let mut map = self.lock();
        let Some(children) = map.get_mut(instance_id) else {
            return Ok(());
        };
        for entry in children.iter_mut() {
            if entry.is_running() {
                entry.stop_requested = true;
                // start_kill is non-blocking; the watcher observes the exit status.
                let _ = entry.child.start_kill();
            }
        }
        Ok(())
    }

    /// Poll one launch of an instance. Returns its exit info once it has ended.
    pub fn poll_exit(&self, instance_id: &str, launch_id: &str) -> Option<LaunchExit> {
        let mut map = self.lock();
        let children = map.get_mut(instance_id)?;
        let entry = children
            .iter_mut()
            .find(|entry| entry.launch_id == launch_id)?;
        entry.refresh();
        let code = entry.exit?;
        Some(LaunchExit {
            code,
            stopped: entry.stop_requested,
        })
    }

    /// Remove a finished launch entry and return how many launch entries remain
    /// for the profile (still waiting for their own watcher to finish).
    pub fn finish_launch(&self, instance_id: &str, launch_id: &str) -> usize {
        let mut map = self.lock();
        let Some(children) = map.get_mut(instance_id) else {
            return 0;
        };
        children.retain(|entry| entry.launch_id != launch_id);
        let remaining = children.len();
        if remaining == 0 {
            map.remove(instance_id);
        }
        remaining
    }
}

pub async fn spawn_game(
    games: &RunningGames,
    instance_id: &str,
    launch_id: &str,
    plan: &PlannedCommand,
    logs: mpsc::UnboundedSender<LogLine>,
) -> Result<u32, LauncherError> {
    let mut command = Command::new(&plan.java_path);
    command
        .args(&plan.args)
        .current_dir(&plan.working_directory)
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .stdin(std::process::Stdio::null())
        .kill_on_drop(false);
    if !plan.natives_directory.is_empty() {
        let current = std::env::var("PATH").unwrap_or_default();
        #[cfg(windows)]
        let combined = format!("{};{}", plan.natives_directory, current);
        #[cfg(not(windows))]
        let combined = format!("{}:{}", plan.natives_directory, current);
        command.env("PATH", combined);
    }
    command.env_remove("_JAVA_OPTIONS");
    for (key, value) in &plan.env_vars {
        command.env(key, value);
    }
    #[cfg(windows)]
    {
        // CREATE_NO_WINDOW — tokio::process::Command exposes creation_flags on Windows.
        command.creation_flags(0x08000000);
    }
    let mut child = command
        .spawn()
        .map_err(|err| crate::error::io_at(&plan.java_path, err))?;
    let pid = child.id().unwrap_or(0);
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    pump(instance_id, "stdout", stdout, logs.clone());
    pump(instance_id, "stderr", stderr, logs);
    games
        .lock()
        .entry(instance_id.to_string())
        .or_default()
        .push(RunningChild {
            launch_id: launch_id.to_string(),
            pid,
            child,
            exit: None,
            stop_requested: false,
        });
    Ok(pid)
}

fn pump<R>(instance_id: &str, stream: &str, pipe: Option<R>, logs: mpsc::UnboundedSender<LogLine>)
where
    R: AsyncRead + Unpin + Send + 'static,
{
    let Some(pipe) = pipe else {
        return;
    };
    let instance_id = instance_id.to_string();
    let stream = stream.to_string();
    tokio::spawn(async move {
        let mut lines = BufReader::new(pipe).lines();
        loop {
            match lines.next_line().await {
                Ok(Some(line)) => {
                    if logs
                        .send(LogLine {
                            instance_id: instance_id.clone(),
                            stream: stream.clone(),
                            line,
                        })
                        .is_err()
                    {
                        break;
                    }
                }
                Ok(None) => break,
                Err(err) => {
                    let _ = logs.send(LogLine {
                        instance_id: instance_id.clone(),
                        stream: stream.clone(),
                        line: format!("log stream closed: {err}"),
                    });
                    break;
                }
            }
        }
    });
}

pub fn working_dir_exists(path: &Path) -> bool {
    path.is_dir()
}
