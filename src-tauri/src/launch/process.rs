use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::Instant;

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

/// Wall-clock playtime for one profile. It starts with the first launch and is
/// credited exactly once when the last launch of the profile exits, so running
/// two accounts at once never doubles (or loses) playtime.
struct ProfileClock {
    since: Instant,
    credited_secs: u64,
}

#[derive(Default)]
struct GamesState {
    children: HashMap<String, Vec<RunningChild>>,
    clocks: HashMap<String, ProfileClock>,
}

/// Tracks every running Minecraft process. Several accounts may run the same
/// profile at once, so one instance can own multiple child processes keyed by
/// their unique `launch_id`.
#[derive(Clone, Default)]
pub struct RunningGames {
    inner: Arc<Mutex<GamesState>>,
}

impl RunningGames {
    fn lock(&self) -> std::sync::MutexGuard<'_, GamesState> {
        self.inner
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Update cached exit codes for every tracked process. Entries stay in the map
    /// until the owning watcher consumes the exit via `finish_launch`.
    pub fn reap(&self) {
        let mut state = self.lock();
        for children in state.children.values_mut() {
            for entry in children.iter_mut() {
                entry.refresh();
            }
        }
    }

    /// True when at least one live process is running for this profile.
    pub fn contains(&self, instance_id: &str) -> bool {
        let mut state = self.lock();
        state
            .children
            .get_mut(instance_id)
            .is_some_and(|children| children.iter_mut().any(|entry| entry.is_running()))
    }

    /// Number of live processes for this profile.
    pub fn count(&self, instance_id: &str) -> usize {
        let mut state = self.lock();
        let Some(children) = state.children.get_mut(instance_id) else {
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
        let mut state = self.lock();
        for children in state.children.values_mut() {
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
            .children
            .get(instance_id)
            .is_some_and(|children| !children.is_empty())
    }

    pub fn is_tracked_launch(&self, instance_id: &str, launch_id: &str) -> bool {
        self.lock()
            .children
            .get(instance_id)
            .is_some_and(|children| children.iter().any(|entry| entry.launch_id == launch_id))
    }

    /// Whether `launch_id` is the oldest live process of the profile. Used so
    /// playtime is written periodically by a single watcher.
    pub fn is_primary(&self, instance_id: &str, launch_id: &str) -> bool {
        let mut state = self.lock();
        let Some(children) = state.children.get_mut(instance_id) else {
            return false;
        };
        for entry in children.iter_mut() {
            if entry.is_running() {
                return entry.launch_id == launch_id;
            }
        }
        false
    }

    /// Write-ahead playtime credit: returns the whole seconds elapsed on the
    /// profile clock since the previous credit and marks them as credited.
    pub fn claim_playtime(&self, instance_id: &str) -> u64 {
        let mut state = self.lock();
        let Some(clock) = state.clocks.get_mut(instance_id) else {
            return 0;
        };
        let elapsed = clock.since.elapsed().as_secs();
        let due = elapsed.saturating_sub(clock.credited_secs);
        if due > 0 {
            clock.credited_secs = elapsed;
        }
        due
    }

    /// PID of the oldest live process of the profile (for Discord presence handoff).
    pub fn first_pid(&self, instance_id: &str) -> Option<u32> {
        let mut state = self.lock();
        let children = state.children.get_mut(instance_id)?;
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
        let mut state = self.lock();
        let Some(children) = state.children.get_mut(instance_id) else {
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
        let mut state = self.lock();
        let children = state.children.get_mut(instance_id)?;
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

    /// Remove a finished launch entry, report how many launch entries remain for
    /// the profile, and — once the last one is gone — return the uncredited
    /// seconds of the profile wall-clock interval so they can be written exactly.
    pub fn finish_launch_with_remaining_secs(
        &self,
        instance_id: &str,
        launch_id: &str,
    ) -> (usize, u64) {
        let mut state = self.lock();
        let remaining = match state.children.get_mut(instance_id) {
            Some(children) => {
                children.retain(|entry| entry.launch_id != launch_id);
                if children.is_empty() {
                    state.children.remove(instance_id);
                    0
                } else {
                    children.len()
                }
            }
            None => 0,
        };
        if remaining == 0 {
            let credit = state
                .clocks
                .remove(instance_id)
                .map(|clock| {
                    clock
                        .since
                        .elapsed()
                        .as_secs()
                        .saturating_sub(clock.credited_secs)
                })
                .unwrap_or(0);
            (0, credit)
        } else {
            (remaining, 0)
        }
    }

    /// Remove a finished launch entry and return how many launch entries remain
    /// for the profile (still waiting for their own watcher to finish).
    pub fn finish_launch(&self, instance_id: &str, launch_id: &str) -> usize {
        self.finish_launch_with_remaining_secs(instance_id, launch_id)
            .0
    }
}

/// True when a command line mentions the instance folder as a whole path,
/// not just as a prefix of a sibling folder (`survival` vs `survival-hardcore`).
fn cmd_mentions_dir(cmd: &str, needle: &str) -> bool {
    if needle.is_empty() {
        return false;
    }
    let bytes = cmd.as_bytes();
    for (start, _) in cmd.match_indices(needle) {
        let end = start + needle.len();
        // Non-ASCII bytes belong to a longer name too (e.g. Cyrillic suffix):
        // only ASCII separators count as a path boundary.
        let boundary =
            |b: u8| b < 0x80 && !b.is_ascii_alphanumeric() && !matches!(b, b'_' | b'-' | b'.');
        let before_ok = start == 0 || boundary(bytes[start - 1]);
        let after_ok = end >= bytes.len() || boundary(bytes[end]);
        if before_ok && after_ok {
            return true;
        }
    }
    false
}

/// Find live Java processes whose command line mentions the given instance folder.
/// Used to recognise Minecraft windows that were started before a launcher restart.
pub fn live_java_pids(instance_dir: &Path) -> Vec<u32> {
    let needle = instance_dir
        .to_string_lossy()
        .replace('/', "\\")
        .to_ascii_lowercase();
    if needle.is_empty() {
        return Vec::new();
    }
    let system = sysinfo::System::new_all();
    let mut pids = Vec::new();
    for (pid, process) in system.processes() {
        let name = process.name().to_string_lossy().to_ascii_lowercase();
        if !name.contains("java") {
            continue;
        }
        let cmd = process
            .cmd()
            .iter()
            .map(|part| part.to_string_lossy().into_owned())
            .collect::<Vec<_>>()
            .join(" ")
            .replace('/', "\\")
            .to_ascii_lowercase();
        if cmd_mentions_dir(&cmd, &needle) {
            pids.push(pid.as_u32());
        }
    }
    pids
}

/// Start time (milliseconds since the Unix epoch) of the oldest live Java process of an instance.
pub fn running_started_ms(instance_dir: &Path) -> Option<u64> {
    let needle = instance_dir
        .to_string_lossy()
        .replace('/', "\\")
        .to_ascii_lowercase();
    if needle.is_empty() {
        return None;
    }
    let system = sysinfo::System::new_all();
    let mut oldest: Option<u64> = None;
    for process in system.processes().values() {
        let name = process.name().to_string_lossy().to_ascii_lowercase();
        if !name.contains("java") {
            continue;
        }
        let cmd = process
            .cmd()
            .iter()
            .map(|part| part.to_string_lossy().into_owned())
            .collect::<Vec<_>>()
            .join(" ")
            .replace('/', "\\")
            .to_ascii_lowercase();
        if !cmd_mentions_dir(&cmd, &needle) {
            continue;
        }
        let started = process.start_time();
        if started == 0 {
            continue;
        }
        let ms = started.saturating_mul(1000);
        oldest = Some(oldest.map_or(ms, |current| current.min(ms)));
    }
    oldest
}

pub fn kill_pids(pids: &[u32]) {
    if pids.is_empty() {
        return;
    }
    let system = sysinfo::System::new_all();
    for pid in pids {
        if let Some(process) = system.process(sysinfo::Pid::from_u32(*pid)) {
            let _ = process.kill_with(sysinfo::Signal::Kill);
        }
    }
}

pub fn find_running_instances(
    instances: &[(String, std::path::PathBuf)],
) -> std::collections::HashSet<String> {
    let mut found = std::collections::HashSet::new();
    let mut needles: Vec<(String, String)> = instances
        .iter()
        .map(|(id, dir)| {
            (
                id.clone(),
                dir.to_string_lossy()
                    .replace('/', "\\")
                    .to_ascii_lowercase(),
            )
        })
        .filter(|(_, needle)| !needle.is_empty())
        .collect();
    if needles.is_empty() {
        return found;
    }
    let system = sysinfo::System::new_all();
    for process in system.processes().values() {
        let name = process.name().to_string_lossy().to_ascii_lowercase();
        if !name.contains("java") {
            continue;
        }
        let cmd = process
            .cmd()
            .iter()
            .map(|part| part.to_string_lossy().into_owned())
            .collect::<Vec<_>>()
            .join(" ")
            .replace('/', "\\")
            .to_ascii_lowercase();
        for (id, needle) in &needles {
            if cmd_mentions_dir(&cmd, needle) {
                found.insert(id.clone());
            }
        }
    }
    needles.clear();
    found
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
    let mut state = games.lock();
    state
        .children
        .entry(instance_id.to_string())
        .or_default()
        .push(RunningChild {
            launch_id: launch_id.to_string(),
            pid,
            child,
            exit: None,
            stop_requested: false,
        });
    state
        .clocks
        .entry(instance_id.to_string())
        .or_insert_with(|| ProfileClock {
            since: Instant::now(),
            credited_secs: 0,
        });
    drop(state);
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

#[cfg(test)]
mod tests {
    use super::cmd_mentions_dir;

    #[test]
    fn instance_dir_matches_only_its_own_path() {
        let survival = r"c:\users\admin\appdata\local\winmoding\instances\survival";
        let hardcore = r"c:\users\admin\appdata\local\winmoding\instances\survival-hardcore";
        let cmd_hardcore = format!("javaw.exe --gameDir {hardcore}");
        assert!(!cmd_mentions_dir(&cmd_hardcore, survival));
        assert!(cmd_mentions_dir(&cmd_hardcore, hardcore));
        let cmd_survival = format!("javaw.exe --gameDir \"{survival}\" --width 1280");
        assert!(cmd_mentions_dir(&cmd_survival, survival));
        let cmd_natives = format!("javaw.exe -Djava.library.path={survival}\\natives\\abc");
        assert!(cmd_mentions_dir(&cmd_natives, survival));
        let cmd_other =
            r"javaw.exe --gameDir c:\users\admin\appdata\local\winmoding\instances\survival2";
        assert!(!cmd_mentions_dir(cmd_other, survival));
        let cmd_cyr = "javaw.exe --gameDir c:\\users\\admin\\appdata\\local\\winmoding\\instances\\survivalтест";
        assert!(!cmd_mentions_dir(cmd_cyr, survival));
    }
}
