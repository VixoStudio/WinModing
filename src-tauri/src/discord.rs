//! Discord Rich Presence over the local Discord IPC pipe.
//!
//! We implement the tiny IPC protocol directly instead of relying on a wrapper
//! library: Discord rejects an invalid client id by closing the pipe right after
//! the handshake, so the handshake reply must be checked. The default client id
//! is the public Discord application named "Minecraft" (`356875570916753438`),
//! but the activity overrides the displayed name with `"name": "WinModing"`
//! (supported by Discord RPC since late 2025), so Discord shows
//! `Playing WinModing` both while sitting in the launcher and in game.
//! A custom application id can still be set in Settings or via
//! `WINMODING_DISCORD_CLIENT_ID` / `%LOCALAPPDATA%\WinModing\meta\discord.client_id`.

use std::fs::OpenOptions;
use std::io::{self, Read, Write};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::OnceLock;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};

/// Public Discord application named "Minecraft" (RPC-enabled). The displayed
/// game name is overridden per-activity with `DISPLAY_NAME`.
const MINECRAFT_DISCORD_APP: &str = "356875570916753438";
const DISPLAY_NAME: &str = "WinModing";
const LAUNCHER_STATE: &str = "WinModing Launcher";
/// Public HTTPS URL of the WinModing icon (`src-tauri/icons/discord-rpc.png`).
/// Discord resolves external activity image URLs into signed media-proxy paths
/// (`mp:external/...`) automatically, so the card shows the WinModing logo
/// instead of the default icon of the underlying Discord application.
const ICON_URL: &str = "https://i.ibb.co/jZ1H0z4L/discord-rpc.png";
/// Art Asset key uploaded to the launcher's own Discord application
/// ("WinModing", id `1584678562680541317`). Used instead of the external URL
/// when a custom Discord Application ID is configured in Settings.
const CUSTOM_APP_ICON_KEY: &str = "winmoding_v2";

#[derive(Clone)]
struct PlayingInfo {
    instance: String,
    account: String,
}

#[derive(Clone)]
enum Cmd {
    Launcher,
    Playing(PlayingInfo),
    SetAccount(Option<String>),
    Clear,
    Reload,
}

static TX: OnceLock<Sender<Cmd>> = OnceLock::new();

fn log_line(message: &str) {
    let Some(dir) = dirs::data_local_dir() else {
        return;
    };
    let root = dir.join(crate::paths::APP_FOLDER);
    let _ = std::fs::create_dir_all(&root);
    let path = root.join("discord-rpc.log");
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "{message}");
    }
}

fn unix_now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_secs() as i64)
        .unwrap_or(0)
}

fn secret_text(file_name: &str, env: &str) -> String {
    if let Some(value) = crate::protocol::env_nonempty(env) {
        return value;
    }
    dirs::data_local_dir()
        .and_then(|dir| {
            std::fs::read_to_string(
                dir.join(crate::paths::APP_FOLDER)
                    .join("meta")
                    .join(file_name),
            )
            .ok()
        })
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_default()
}

fn valid_client_id(value: &str) -> bool {
    let trimmed = value.trim();
    !trimmed.is_empty() && trimmed.len() <= 32 && trimmed.chars().all(|ch| ch.is_ascii_digit())
}

fn configured_client_ids() -> Vec<String> {
    let mut ids: Vec<String> = Vec::new();
    // 1. Explicit client id from launcher settings.
    if let Ok(paths) = crate::paths::AppPaths::resolve() {
        let settings = crate::settings::load(&paths);
        if let Some(custom) = settings.discord_client_id.as_deref() {
            if valid_client_id(custom) && !ids.iter().any(|item| item == custom.trim()) {
                ids.push(custom.trim().to_string());
            }
        }
    }
    // 2. Meta file / environment override.
    let custom = secret_text("discord.client_id", "WINMODING_DISCORD_CLIENT_ID");
    if valid_client_id(&custom) && !ids.iter().any(|item| item == custom.trim()) {
        ids.push(custom.trim().to_string());
    }
    ids
}

fn client_ids() -> Vec<String> {
    let mut ids = configured_client_ids();
    // 3. Built-in default ("Minecraft" application).
    let default = MINECRAFT_DISCORD_APP.to_string();
    if !ids.contains(&default) {
        ids.push(default);
    }
    ids
}

#[cfg(windows)]
fn open_pipe() -> Option<std::fs::File> {
    use std::os::windows::fs::OpenOptionsExt;
    for index in 0..10u8 {
        for prefix in [r"\\?\pipe\discord-ipc-", r"\\.\pipe\discord-ipc-"] {
            let path = format!("{prefix}{index}");
            if let Ok(file) = OpenOptions::new().access_mode(0x3).open(&path) {
                return Some(file);
            }
        }
    }
    None
}

#[cfg(not(windows))]
fn open_pipe() -> Option<std::fs::File> {
    None
}

fn pack_frame(opcode: u32, payload: &Value) -> io::Result<Vec<u8>> {
    let body = serde_json::to_vec(payload)
        .map_err(|err| io::Error::new(io::ErrorKind::InvalidData, err.to_string()))?;
    let mut frame = Vec::with_capacity(8 + body.len());
    frame.extend_from_slice(&opcode.to_le_bytes());
    frame.extend_from_slice(&(body.len() as u32).to_le_bytes());
    frame.extend_from_slice(&body);
    Ok(frame)
}

fn write_frame(stream: &mut std::fs::File, opcode: u32, payload: &Value) -> io::Result<()> {
    let frame = pack_frame(opcode, payload)?;
    stream.write_all(&frame)?;
    stream.flush()
}

fn read_frame(stream: &mut std::fs::File) -> io::Result<Value> {
    let mut header = [0u8; 8];
    stream.read_exact(&mut header)?;
    let length = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
    if length == 0 || length > 4 * 1024 * 1024 {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            format!("invalid Discord IPC frame length {length}"),
        ));
    }
    let mut body = vec![0u8; length];
    stream.read_exact(&mut body)?;
    serde_json::from_slice(&body)
        .map_err(|err| io::Error::new(io::ErrorKind::InvalidData, err.to_string()))
}

struct IpcConnection {
    stream: std::fs::File,
    client_id: String,
}

impl IpcConnection {
    fn connect(log_missing: bool) -> Option<Self> {
        for client_id in client_ids() {
            let Some(mut stream) = open_pipe() else {
                if log_missing {
                    log_line("discord is not running (no IPC pipe)");
                }
                return None;
            };
            let handshake = json!({ "v": 1, "client_id": client_id });
            if let Err(err) = write_frame(&mut stream, 0, &handshake) {
                log_line(&format!("handshake write failed for client_id={client_id}: {err}"));
                continue;
            }
            match read_frame(&mut stream) {
                Ok(reply) => {
                    if reply.get("evt").and_then(Value::as_str) == Some("READY") {
                        log_line(&format!("connected client_id={client_id}"));
                        return Some(Self { stream, client_id });
                    }
                    let code = reply
                        .pointer("/data/code")
                        .and_then(Value::as_i64)
                        .unwrap_or(0);
                    let message = reply
                        .pointer("/data/message")
                        .and_then(Value::as_str)
                        .unwrap_or("");
                    log_line(&format!(
                        "handshake rejected client_id={client_id} code={code} message={message}"
                    ));
                }
                Err(err) => log_line(&format!(
                    "handshake read failed for client_id={client_id}: {err}"
                )),
            }
        }
        None
    }

    fn request(&mut self, activity: Value) -> Result<Value, String> {
        let nonce = uuid::Uuid::new_v4().to_string();
        let command = json!({
            "cmd": "SET_ACTIVITY",
            "args": {
                "pid": std::process::id(),
                "activity": activity,
            },
            "nonce": nonce,
        });
        write_frame(&mut self.stream, 1, &command).map_err(|err| err.to_string())?;
        for _ in 0..4 {
            let reply = read_frame(&mut self.stream).map_err(|err| err.to_string())?;
            if reply.get("nonce").and_then(Value::as_str) == Some(nonce.as_str())
                || reply.get("cmd").and_then(Value::as_str) == Some("SET_ACTIVITY")
            {
                return Ok(reply);
            }
        }
        Err("Discord did not answer SET_ACTIVITY".into())
    }

    fn set_activity(&mut self, activity: Value) -> Result<String, String> {
        let reply = self.request(activity)?;
        if reply.get("evt").and_then(Value::as_str) == Some("ERROR") {
            let message = reply
                .pointer("/data/message")
                .and_then(Value::as_str)
                .unwrap_or("unknown error");
            return Err(format!("Discord rejected activity: {message}"));
        }
        Ok(reply
            .pointer("/data/name")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string())
    }

    fn clear_activity(&mut self) -> Result<(), String> {
        let _ = self.request(Value::Null)?;
        Ok(())
    }
}

fn rpc_enabled() -> bool {
    crate::paths::AppPaths::resolve()
        .ok()
        .map(|paths| crate::settings::load(&paths).discord_rpc)
        .unwrap_or(true)
}

fn winmoding_assets(use_app_asset: bool) -> Value {
    let image = if use_app_asset {
        CUSTOM_APP_ICON_KEY
    } else {
        ICON_URL
    };
    json!({
        "large_image": image,
        "large_text": DISPLAY_NAME,
    })
}

/// Second/third line of the activity card: `Аккаунт: <username>` so friends can
/// see which Minecraft account is used; falls back to the launcher label.
fn activity_state(account: Option<&str>) -> String {
    let name = account.unwrap_or("").trim();
    if name.is_empty() {
        return LAUNCHER_STATE.to_string();
    }
    let short: String = name.chars().take(110).collect();
    format!("Аккаунт: {short}")
}

fn playing_activity(
    instance: &str,
    account: &str,
    started: i64,
    use_app_asset: bool,
) -> Value {
    let details: String = instance.trim().chars().take(128).collect();
    json!({
        "name": DISPLAY_NAME,
        "type": 0,
        "status_display_type": 0,
        "details": if details.is_empty() { "Minecraft" } else { details.as_str() },
        "state": activity_state(Some(account)),
        "timestamps": { "start": started },
        "assets": winmoding_assets(use_app_asset),
    })
}

fn launcher_activity(account: Option<&str>, started: i64, use_app_asset: bool) -> Value {
    json!({
        "name": DISPLAY_NAME,
        "type": 0,
        "status_display_type": 0,
        "details": "В лаунчере",
        "state": activity_state(account),
        "timestamps": { "start": started },
        "assets": winmoding_assets(use_app_asset),
    })
}

struct Rpc {
    conn: Option<IpcConnection>,
    started: i64,
    /// Account name shown while sitting in the launcher.
    account: Option<String>,
    playing: Option<PlayingInfo>,
    launcher: bool,
    logged_label: Option<String>,
    missing_logged: bool,
}

impl Rpc {
    fn new() -> Self {
        Self {
            conn: None,
            started: unix_now(),
            account: None,
            playing: None,
            launcher: false,
            logged_label: None,
            missing_logged: false,
        }
    }

    fn ensure_connected(&mut self) -> bool {
        if self.conn.is_none() {
            let log_missing = !self.missing_logged;
            self.conn = IpcConnection::connect(log_missing);
            if self.conn.is_some() {
                self.missing_logged = false;
                self.started = unix_now();
            } else if log_missing {
                self.missing_logged = true;
            }
        }
        self.conn.is_some()
    }

    fn send_activity_payload(&mut self, payload: Value, label: &str) {
        if !self.ensure_connected() {
            return;
        }
        let result = match self.conn.as_mut() {
            Some(conn) => conn.set_activity(payload.clone()),
            None => return,
        };
        match result {
            Ok(app_name) => {
                if !app_name.is_empty() && self.logged_label.as_deref() != Some(label) {
                    log_line(&format!("activity set: app={app_name} ({label})"));
                    self.logged_label = Some(label.to_string());
                }
            }
            Err(err) => {
                log_line(&format!("set_activity failed ({label}): {err}"));
                // Connection may be stale (Discord restarted): reconnect once.
                self.conn = None;
                if !self.ensure_connected() {
                    return;
                }
                match self.conn.as_mut().map(|conn| conn.set_activity(payload)) {
                    Some(Ok(_)) => {}
                    Some(Err(retry_err)) => {
                        log_line(&format!("set_activity retry failed ({label}): {retry_err}"));
                        self.conn = None;
                    }
                    None => {}
                }
            }
        }
    }

    /// True when connected (or configured) with a custom Discord application
    /// (our own "WinModing" app), whose uploaded art asset `winmoding` should be
    /// used instead of the external icon URL needed by the public Minecraft app.
    fn use_app_icon(&self) -> bool {
        match &self.conn {
            Some(conn) => conn.client_id != MINECRAFT_DISCORD_APP,
            None => configured_client_ids()
                .iter()
                .any(|id| id != MINECRAFT_DISCORD_APP),
        }
    }

    fn apply_playing(&mut self, info: &PlayingInfo) {
        if !rpc_enabled() {
            self.clear();
            return;
        }
        self.launcher = false;
        let account = info.account.trim();
        if !account.is_empty() {
            self.account = Some(account.to_string());
        }
        self.playing = Some(info.clone());
        let payload = playing_activity(
            &info.instance,
            account,
            self.started,
            self.use_app_icon(),
        );
        let label = if account.is_empty() {
            format!("профиль {}", info.instance)
        } else {
            format!("профиль {} ({account})", info.instance)
        };
        self.send_activity_payload(payload, &label);
    }

    fn apply_launcher(&mut self) {
        if !rpc_enabled() {
            self.clear();
            return;
        }
        self.playing = None;
        self.launcher = true;
        let account = self.account.clone();
        let payload = launcher_activity(account.as_deref(), self.started, self.use_app_icon());
        let label = match account.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            Some(name) => format!("лаунчер ({name})"),
            None => "лаунчер".to_string(),
        };
        self.send_activity_payload(payload, &label);
    }

    /// Selected launcher account changed (or accounts were reloaded).
    fn apply_account(&mut self, account: Option<String>) {
        let normalized = account
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty());
        if self.account == normalized {
            return;
        }
        self.account = normalized;
        if self.launcher && self.playing.is_none() {
            self.apply_launcher();
        }
    }

    fn clear(&mut self) {
        self.playing = None;
        self.launcher = false;
        if let Some(conn) = self.conn.as_mut() {
            if let Err(err) = conn.clear_activity() {
                log_line(&format!("clear_activity failed: {err}"));
                self.conn = None;
            }
        }
    }

    fn reload(&mut self) {
        self.conn = None;
        self.logged_label = None;
        if let Some(playing) = self.playing.clone() {
            self.apply_playing(&playing);
        } else if self.launcher {
            self.apply_launcher();
        }
    }
}

pub fn start() {
    if TX.get().is_some() {
        return;
    }
    let (tx, rx) = mpsc::channel::<Cmd>();
    let _ = TX.set(tx);
    thread::spawn(move || {
        log_line("rpc thread start");
        let mut rpc = Rpc::new();
        loop {
            // While connected, refresh the activity periodically (well below
            // Discord's 5 updates / 20 s limit). While disconnected, retry the
            // IPC pipe often so a Discord launched later is picked up quickly.
            let timeout = if rpc.conn.is_some() {
                Duration::from_secs(15)
            } else {
                Duration::from_secs(6)
            };
            match rx.recv_timeout(timeout) {
                Ok(Cmd::Launcher) => rpc.apply_launcher(),
                Ok(Cmd::Playing(info)) => rpc.apply_playing(&info),
                Ok(Cmd::SetAccount(account)) => rpc.apply_account(account),
                Ok(Cmd::Clear) => rpc.clear(),
                Ok(Cmd::Reload) => rpc.reload(),
                Err(RecvTimeoutError::Timeout) => {
                    if let Some(info) = rpc.playing.clone() {
                        rpc.apply_playing(&info);
                    } else if rpc.launcher {
                        rpc.apply_launcher();
                    }
                }
                Err(RecvTimeoutError::Disconnected) => break,
            }
        }
    });
}

fn send_cmd(cmd: Cmd) {
    start();
    if let Some(tx) = TX.get() {
        let _ = tx.send(cmd);
    }
}

pub fn set_idle() {
    send_cmd(Cmd::Clear);
}

/// Presence while the user is sitting in the launcher (no game running).
pub fn set_launcher() {
    send_cmd(Cmd::Launcher);
}

pub fn set_playing(instance: &str, account: &str, _pid: u32) {
    send_cmd(Cmd::Playing(PlayingInfo {
        instance: instance.to_string(),
        account: account.to_string(),
    }));
}

/// Tell Discord which launcher account is currently selected, so the status
/// card shows `Аккаунт: <username>` next to “В лаунчере”.
pub fn set_account(account: Option<String>) {
    send_cmd(Cmd::SetAccount(account));
}

/// Called after the user changes the Discord client id in Settings.
pub fn reload() {
    send_cmd(Cmd::Reload);
}

pub fn disconnect() {
    send_cmd(Cmd::Clear);
}

/// Game exit is watched inside `launch_game`, so no extra child watcher is needed.
pub fn spawn_watcher_if_playing() {}

/// Legacy entry used by `--discord-rpc` mode (kept for compatibility).
pub fn watch_until_exit(pid: u32, instance: &str) {
    thread::sleep(Duration::from_millis(400));
    let mut rpc = Rpc::new();
    let info = PlayingInfo {
        instance: instance.to_string(),
        account: String::new(),
    };
    rpc.apply_playing(&info);
    loop {
        thread::sleep(Duration::from_secs(5));
        if pid == 0 || !crate::java::pid_is_running(pid) {
            rpc.clear();
            break;
        }
        rpc.apply_playing(&info);
    }
}
