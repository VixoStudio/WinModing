use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use base64::Engine;
use md5::{Digest, Md5};
use serde::Serialize;
use tauri::State;

use crate::error::LauncherError;
use crate::net::HttpPool;
use crate::protocol::assert_trusted_https;
use crate::state::AppState;

/// Instance folders hold tens of thousands of files; the size is only shown
/// as information, so a short cache keeps the UI from re-walking the disk.
const SIZE_CACHE_TTL: Duration = Duration::from_secs(60);
/// Upper bound for icons read into memory and shipped to the webview as base64.
const MAX_IMAGE_BYTES: u64 = 8 * 1024 * 1024;

#[tauri::command]
pub fn drag_window(window: tauri::WebviewWindow) {
    crate::window::start_os_drag(&window);
}

/// Window controls for the custom titlebar.
#[tauri::command]
pub fn wm_window_minimize(app: tauri::AppHandle) {
    use tauri::Manager;
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.minimize();
    }
}

#[tauri::command]
pub fn wm_window_maximize_toggle(app: tauri::AppHandle) {
    use tauri::Manager;
    if let Some(window) = app.get_webview_window("main") {
        let maximized = window.is_maximized().unwrap_or(false);
        if maximized {
            let _ = window.unmaximize();
        } else {
            let _ = window.maximize();
        }
    }
}

#[tauri::command]
pub fn wm_window_is_maximized(app: tauri::AppHandle) -> bool {
    use tauri::Manager;
    app.get_webview_window("main")
        .and_then(|window| window.is_maximized().ok())
        .unwrap_or(false)
}

#[tauri::command]
pub fn wm_window_close(app: tauri::AppHandle) {
    use tauri::Manager;
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.close();
    }
}

fn sum_instance_dir(dir: &Path) -> (u64, u64, u64) {
    let mut bytes = 0u64;
    let mut mods = 0u64;
    let mut mods_disabled = 0u64;
    let is_mods_dir = dir
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.eq_ignore_ascii_case("mods"));
    let Ok(entries) = std::fs::read_dir(dir) else {
        return (0, 0, 0);
    };
    for entry in entries.flatten() {
        let path = entry.path();
        // `DirEntry::metadata` does not follow links: a junction inside the
        // profile must neither count foreign bytes nor loop back on itself.
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        if file_type.is_symlink() {
            continue;
        }
        if file_type.is_dir() {
            let (b, m, d) = sum_instance_dir(&path);
            bytes += b;
            mods += m;
            mods_disabled += d;
            continue;
        }
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        bytes += meta.len();
        if is_mods_dir {
            let name = path
                .file_name()
                .map(|v| v.to_string_lossy().to_ascii_lowercase())
                .unwrap_or_default();
            if name.ends_with(".jar.disabled") || name.ends_with(".zip.disabled") {
                mods_disabled += 1;
            } else if name.ends_with(".jar") || name.ends_with(".zip") {
                mods += 1;
            }
        }
    }
    (bytes, mods, mods_disabled)
}

type SizeCache = Mutex<HashMap<String, (Instant, serde_json::Value)>>;

fn size_cache() -> &'static SizeCache {
    static CACHE: OnceLock<SizeCache> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn cached_instance_size(id: &str) -> Option<serde_json::Value> {
    let cache = size_cache()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    cache
        .get(id)
        .filter(|(at, _)| at.elapsed() < SIZE_CACHE_TTL)
        .map(|(_, value)| value.clone())
}

fn remember_instance_size(id: &str, value: serde_json::Value) {
    if let Ok(mut cache) = size_cache().lock() {
        cache.insert(id.to_string(), (Instant::now(), value));
    }
}

#[tauri::command]
pub async fn wm_instance_size(
    state: State<'_, AppState>,
    id: String,
) -> Result<serde_json::Value, LauncherError> {
    if !crate::domain::instance_id_is_safe(&id) {
        return Err(LauncherError::Message("unsafe instance id".into()));
    }
    if let Some(value) = cached_instance_size(&id) {
        return Ok(value);
    }
    let root = state.paths.instance_dir(&id);
    drop(state);
    // A full profile walk takes seconds on a large instance: never on the UI thread.
    let (bytes, mods, mods_disabled) = tokio::task::spawn_blocking(move || sum_instance_dir(&root))
        .await
        .map_err(|err| LauncherError::Message(err.to_string()))?;
    let value = serde_json::json!({
        "ok": true,
        "bytes": bytes,
        "total": bytes,
        "mods": mods,
        "modsDisabled": mods_disabled,
    });
    remember_instance_size(&id, value.clone());
    Ok(value)
}

fn plain_path(path: &Path) -> PathBuf {
    // `canonicalize` returns `\\?\C:\...` on Windows: strip the verbatim prefix
    // so the value can be compared, displayed and passed back by the frontend.
    let text = path.display().to_string();
    if let Some(rest) = text.strip_prefix(r"\\?\UNC\") {
        return PathBuf::from(format!(r"\\{rest}"));
    }
    if let Some(rest) = text.strip_prefix(r"\\?\") {
        return PathBuf::from(rest);
    }
    path.to_path_buf()
}

/// Component-wise, case-insensitive prefix test (Windows paths ignore case).
fn is_under(candidate: &Path, base: &Path) -> bool {
    fn key(path: &Path) -> Vec<String> {
        path.components()
            .map(|part| part.as_os_str().to_string_lossy().to_lowercase())
            .collect()
    }
    let candidate = key(candidate);
    let base = key(base);
    candidate.len() >= base.len() && candidate[..base.len()] == base
}

/// Resolve `path` (absolute, or relative to `root`) and refuse anything that
/// escapes `root`. The target itself may not exist yet — a new file is written
/// into an existing folder — so the nearest existing ancestor is canonicalized
/// (junctions and symlinks are followed) and the missing tail is appended.
fn safe_under(root: &Path, path: &Path) -> Result<PathBuf, LauncherError> {
    let joined = if path.is_absolute() {
        path.to_path_buf()
    } else {
        root.join(path)
    };
    let mut ancestor = joined.clone();
    let mut tail: Vec<std::ffi::OsString> = Vec::new();
    while !ancestor.exists() {
        match (
            ancestor.parent().map(Path::to_path_buf),
            ancestor.file_name().map(std::ffi::OsString::from),
        ) {
            (Some(parent), Some(name)) => {
                tail.push(name);
                ancestor = parent;
            }
            _ => break,
        }
    }
    let mut resolved = std::fs::canonicalize(&ancestor).unwrap_or_else(|_| ancestor.clone());
    for name in tail.iter().rev() {
        resolved.push(name);
    }
    let base = std::fs::canonicalize(root).unwrap_or_else(|_| root.to_path_buf());
    if !is_under(&resolved, &base) {
        return Err(LauncherError::Message(
            "path is outside the launcher directory".into(),
        ));
    }
    Ok(plain_path(&resolved))
}

#[tauri::command]
pub async fn wm_loader_choices(
    state: State<'_, AppState>,
    loader: String,
    minecraft_version: String,
) -> Result<Vec<serde_json::Value>, LauncherError> {
    let http = state.http.clone();
    crate::launch::modern_loader::loader_choices(
        &http,
        crate::domain::LoaderKind::parse(&loader),
        &minecraft_version,
    )
    .await
}

#[tauri::command]
pub async fn wm_list_dir(
    state: State<'_, AppState>,
    path: String,
) -> Result<Vec<serde_json::Value>, LauncherError> {
    let target = safe_under(&state.paths.root, Path::new(&path))?;
    drop(state);
    tokio::task::spawn_blocking(move || list_dir(&target))
        .await
        .map_err(|err| LauncherError::Message(err.to_string()))?
}

fn list_dir(target: &Path) -> Result<Vec<serde_json::Value>, LauncherError> {
    let mut out = Vec::new();
    let entries = std::fs::read_dir(target).map_err(|err| crate::error::io_at(target, err))?;
    for entry in entries.flatten() {
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        let is_dir = file_type.is_dir();
        let size = if is_dir {
            0
        } else {
            entry.metadata().map(|m| m.len()).unwrap_or(0)
        };
        out.push(serde_json::json!({
            "name": entry.file_name().to_string_lossy(),
            "path": plain_path(&entry.path()).display().to_string(),
            "kind": if is_dir { "directory" } else { "file" },
            "size": size,
            "modified_at": entry
                .metadata()
                .ok()
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0),
            "editable": !is_dir,
        }));
    }
    out.sort_by(|a, b| {
        let dir = |item: &serde_json::Value| {
            item.get("kind").and_then(|v| v.as_str()) == Some("directory")
        };
        dir(b).cmp(&dir(a)).then_with(|| {
            a.get("name")
                .and_then(|v| v.as_str())
                .cmp(&b.get("name").and_then(|v| v.as_str()))
        })
    });
    Ok(out)
}

#[tauri::command]
pub async fn wm_read_text_file(
    state: State<'_, AppState>,
    path: String,
) -> Result<String, LauncherError> {
    let target = safe_under(&state.paths.root, Path::new(&path))?;
    drop(state);
    tokio::task::spawn_blocking(move || {
        // Editor-style files are small; refuse to pull a huge file into the webview.
        let len = std::fs::metadata(&target).map(|m| m.len()).unwrap_or(0);
        if len > 8 * 1024 * 1024 {
            return Err(LauncherError::Message(format!(
                "{} is too large to open in the editor ({len} bytes)",
                target.display()
            )));
        }
        std::fs::read_to_string(&target).map_err(|err| crate::error::io_at(&target, err))
    })
    .await
    .map_err(|err| LauncherError::Message(err.to_string()))?
}

#[tauri::command]
pub async fn wm_write_text_file(
    state: State<'_, AppState>,
    path: String,
    content: String,
) -> Result<bool, LauncherError> {
    let target = safe_under(&state.paths.root, Path::new(&path))?;
    drop(state);
    tokio::task::spawn_blocking(move || {
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent).map_err(|err| crate::error::io_at(parent, err))?;
        }
        std::fs::write(&target, content).map_err(|err| crate::error::io_at(&target, err))?;
        Ok(true)
    })
    .await
    .map_err(|err| LauncherError::Message(err.to_string()))?
}

#[tauri::command]
pub async fn wm_write_instance_file(
    state: State<'_, AppState>,
    instance_id: String,
    relative_path: String,
    data_base64: String,
) -> Result<bool, LauncherError> {
    if !crate::domain::instance_id_is_safe(&instance_id) {
        return Err(LauncherError::Message("unsafe instance id".into()));
    }
    let instance_root = state.paths.instance_dir(&instance_id);
    let target = safe_under(&instance_root, Path::new(&relative_path))?;
    drop(state);
    tokio::task::spawn_blocking(move || {
        use base64::Engine;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(data_base64.trim())
            .map_err(|err| LauncherError::Message(format!("invalid base64: {err}")))?;
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent).map_err(|err| crate::error::io_at(parent, err))?;
        }
        std::fs::write(&target, bytes).map_err(|err| crate::error::io_at(&target, err))?;
        Ok(true)
    })
    .await
    .map_err(|err| LauncherError::Message(err.to_string()))?
}

/// Run a blocking filesystem job on the blocking pool (never on the UI thread).
async fn run_blocking<T: Send + 'static>(
    job: impl FnOnce() -> Result<T, LauncherError> + Send + 'static,
) -> Result<T, LauncherError> {
    tokio::task::spawn_blocking(job)
        .await
        .map_err(|err| LauncherError::Message(err.to_string()))?
}

fn same_folder(a: &Path, b: &Path) -> bool {
    is_under(a, b) && is_under(b, a)
}

/// The launcher root, the entries it owns directly under it (`instances`,
/// `meta`, `runtime`, the database) and the profile folders themselves are
/// never renamed or deleted from the built-in file manager: a profile folder
/// renamed behind the launcher's back leaves a record pointing at nothing
/// (instances are renamed and removed through the library instead).
/// Wallpapers and scene pictures live directly in the launcher root, but the
/// user must be able to remove them ("Убрать фон" / "Убрать сцену").
fn is_ui_appearance_file(target: &Path) -> bool {
    let Some(name) = target
        .file_name()
        .map(|value| value.to_string_lossy().to_lowercase())
    else {
        return false;
    };
    ["ui-background.", "ui-scene."]
        .iter()
        .any(|prefix| name.starts_with(prefix))
}

fn is_launcher_owned(target: &Path, root: &Path, instances: &Path) -> bool {
    same_folder(target, root)
        || (target
            .parent()
            .is_some_and(|parent| same_folder(parent, root))
            && !is_ui_appearance_file(target))
        || target
            .parent()
            .is_some_and(|parent| same_folder(parent, instances))
}

fn valid_file_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 255
        && name != "."
        && name != ".."
        && !name.chars().any(|ch| {
            ch.is_control() || matches!(ch, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|')
        })
        && !name.ends_with([' ', '.'])
}

/// Recursive copy that does not follow junctions or symlinks (they are copied
/// as plain files would be — skipped — so a link can never loop the walk).
pub(crate) fn copy_tree(source: &Path, dest: &Path) -> Result<(), LauncherError> {
    std::fs::create_dir_all(dest).map_err(|err| crate::error::io_at(dest, err))?;
    let entries = std::fs::read_dir(source).map_err(|err| crate::error::io_at(source, err))?;
    for entry in entries {
        let entry = entry.map_err(|err| crate::error::io_at(source, err))?;
        let path = entry.path();
        let target = dest.join(entry.file_name());
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        if file_type.is_symlink() {
            continue;
        }
        if file_type.is_dir() {
            copy_tree(&path, &target)?;
        } else if file_type.is_file() {
            std::fs::copy(&path, &target).map_err(|err| crate::error::io_at(&target, err))?;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn wm_create_dir(
    state: State<'_, AppState>,
    path: String,
) -> Result<bool, LauncherError> {
    let target = safe_under(&state.paths.root, Path::new(&path))?;
    drop(state);
    run_blocking(move || {
        std::fs::create_dir_all(&target).map_err(|err| crate::error::io_at(&target, err))?;
        Ok(true)
    })
    .await
}

#[tauri::command]
pub async fn wm_rename(
    state: State<'_, AppState>,
    path: String,
    new_name: String,
) -> Result<bool, LauncherError> {
    let root = state.paths.root.clone();
    let instances = state.paths.instances.clone();
    let target = safe_under(&root, Path::new(&path))?;
    if is_launcher_owned(&target, &root, &instances) {
        return Err(LauncherError::Message(
            "this folder belongs to the launcher and cannot be renamed".into(),
        ));
    }
    let new_name = new_name.trim();
    if !valid_file_name(new_name) {
        return Err(LauncherError::Message("invalid file name".into()));
    }
    let Some(parent) = target.parent().map(Path::to_path_buf) else {
        return Err(LauncherError::Message("invalid path".into()));
    };
    let renamed = safe_under(&parent, Path::new(new_name))?;
    drop(state);
    run_blocking(move || {
        if renamed.exists() {
            return Err(LauncherError::Message(format!(
                "{} already exists",
                renamed.display()
            )));
        }
        std::fs::rename(&target, &renamed).map_err(|err| crate::error::io_at(&target, err))?;
        Ok(true)
    })
    .await
}

#[tauri::command]
pub async fn wm_remove(state: State<'_, AppState>, path: String) -> Result<bool, LauncherError> {
    let root = state.paths.root.clone();
    let instances = state.paths.instances.clone();
    let target = safe_under(&root, Path::new(&path))?;
    if is_launcher_owned(&target, &root, &instances) {
        return Err(LauncherError::Message(
            "this folder belongs to the launcher and cannot be deleted".into(),
        ));
    }
    drop(state);
    run_blocking(move || {
        let meta =
            std::fs::symlink_metadata(&target).map_err(|err| crate::error::io_at(&target, err))?;
        let file_type = meta.file_type();
        // A junction or symlink is removed itself, never what it points to.
        let result = if file_type.is_symlink() {
            std::fs::remove_dir(&target).or_else(|_| std::fs::remove_file(&target))
        } else if file_type.is_dir() {
            std::fs::remove_dir_all(&target)
        } else {
            std::fs::remove_file(&target)
        };
        result.map_err(|err| crate::error::io_at(&target, err))?;
        Ok(true)
    })
    .await
}

/// Write a binary file (base64 payload) anywhere under the launcher root:
/// uploads and imports in the file manager.
#[tauri::command]
pub async fn wm_write_binary_file(
    state: State<'_, AppState>,
    path: String,
    data_base64: String,
) -> Result<bool, LauncherError> {
    let target = safe_under(&state.paths.root, Path::new(&path))?;
    drop(state);
    run_blocking(move || {
        use base64::Engine;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(data_base64.trim())
            .map_err(|err| LauncherError::Message(format!("invalid base64: {err}")))?;
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent).map_err(|err| crate::error::io_at(parent, err))?;
        }
        std::fs::write(&target, bytes).map_err(|err| crate::error::io_at(&target, err))?;
        Ok(true)
    })
    .await
}

/// Copy arbitrary chosen files into a folder under the launcher root (mods,
/// resourcepacks, shaderpacks, instance files). Existing files are kept: the
/// copy gets a « (2)» suffix instead of being overwritten.
#[tauri::command]
pub async fn wm_copy_files(
    state: State<'_, AppState>,
    dest_dir: String,
    paths: Vec<String>,
) -> Result<Vec<String>, LauncherError> {
    let dest_root = safe_under(&state.paths.root, Path::new(&dest_dir))?;
    drop(state);
    run_blocking(move || {
        std::fs::create_dir_all(&dest_root).map_err(|err| crate::error::io_at(&dest_root, err))?;
        let mut copied = Vec::new();
        for raw in paths {
            let src = PathBuf::from(raw.trim());
            if !src.is_file() {
                continue;
            }
            let Some(name) = src.file_name().map(|v| v.to_os_string()) else {
                continue;
            };
            let mut target = dest_root.join(&name);
            if target.exists() {
                let path = Path::new(&name);
                let stem = path
                    .file_stem()
                    .map(|s| s.to_string_lossy().into_owned())
                    .unwrap_or_else(|| "file".into());
                let ext = path
                    .extension()
                    .map(|s| format!(".{}", s.to_string_lossy()))
                    .unwrap_or_default();
                for n in 2..1000 {
                    let candidate = dest_root.join(format!("{stem} ({n}){ext}"));
                    if !candidate.exists() {
                        target = candidate;
                        break;
                    }
                }
            }
            std::fs::copy(&src, &target).map_err(|err| crate::error::io_at(&target, err))?;
            copied.push(
                target
                    .file_name()
                    .map(|v| v.to_string_lossy().into_owned())
                    .unwrap_or_default(),
            );
        }
        Ok(copied)
    })
    .await
}

/// Export chosen files from under the launcher root into a folder picked by the
/// user (bulk screenshot download). Only launcher-owned files may be exported.
#[tauri::command]
pub async fn wm_export_files(
    state: State<'_, AppState>,
    dest_dir: String,
    paths: Vec<String>,
) -> Result<Vec<String>, LauncherError> {
    let root = state.paths.root.clone();
    let dest_root = PathBuf::from(dest_dir.trim());
    if dest_root.as_os_str().is_empty() {
        return Err(LauncherError::Message("destination folder is empty".into()));
    }
    let mut sources = Vec::new();
    for raw in paths {
        sources.push(safe_under(&root, Path::new(&raw))?);
    }
    drop(state);
    run_blocking(move || {
        std::fs::create_dir_all(&dest_root).map_err(|err| crate::error::io_at(&dest_root, err))?;
        let mut copied = Vec::new();
        for src in sources {
            if !src.is_file() {
                continue;
            }
            let Some(name) = src.file_name().map(|v| v.to_os_string()) else {
                continue;
            };
            let mut target = dest_root.join(&name);
            if target.exists() {
                let path = Path::new(&name);
                let stem = path
                    .file_stem()
                    .map(|s| s.to_string_lossy().into_owned())
                    .unwrap_or_else(|| "file".into());
                let ext = path
                    .extension()
                    .map(|s| format!(".{}", s.to_string_lossy()))
                    .unwrap_or_default();
                for n in 2..1000 {
                    let candidate = dest_root.join(format!("{stem} ({n}){ext}"));
                    if !candidate.exists() {
                        target = candidate;
                        break;
                    }
                }
            }
            std::fs::copy(&src, &target).map_err(|err| crate::error::io_at(&target, err))?;
            copied.push(
                target
                    .file_name()
                    .map(|v| v.to_string_lossy().into_owned())
                    .unwrap_or_default(),
            );
        }
        Ok(copied)
    })
    .await
}

/// Copy a folder (a world, a config directory) to a new path under the root.
#[tauri::command]
pub async fn wm_copy_dir(
    state: State<'_, AppState>,
    path: String,
    new_path: String,
) -> Result<bool, LauncherError> {
    let root = state.paths.root.clone();
    let instances = state.paths.instances.clone();
    let source = safe_under(&root, Path::new(&path))?;
    let dest = safe_under(&root, Path::new(&new_path))?;
    if is_launcher_owned(&source, &root, &instances) || is_launcher_owned(&dest, &root, &instances)
    {
        return Err(LauncherError::Message(
            "this folder belongs to the launcher and cannot be copied".into(),
        ));
    }
    if is_under(&dest, &source) {
        return Err(LauncherError::Message(
            "a folder cannot be copied into itself".into(),
        ));
    }
    drop(state);
    run_blocking(move || {
        if dest.exists() {
            return Err(LauncherError::Message(format!(
                "{} already exists",
                dest.display()
            )));
        }
        if !source.is_dir() {
            return Err(LauncherError::Message(format!(
                "{} is not a folder",
                source.display()
            )));
        }
        copy_tree(&source, &dest)?;
        Ok(true)
    })
    .await
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct WorldEntry {
    pub name: String,
    pub path: String,
    pub size: u64,
    pub modified: i64,
    pub icon: Option<String>,
}

type DirSizeCache = Mutex<HashMap<PathBuf, (Instant, u64)>>;

/// Folder sizes (a world can hold a hundred thousand files) change slowly;
/// they are refreshed at most every ten minutes.
const DIR_SIZE_CACHE_TTL: Duration = Duration::from_secs(10 * 60);

fn dir_size_cache() -> &'static DirSizeCache {
    static CACHE: OnceLock<DirSizeCache> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn cached_dir_size(path: &Path) -> u64 {
    if let Some((at, bytes)) = dir_size_cache()
        .lock()
        .ok()
        .and_then(|cache| cache.get(path).cloned())
    {
        if at.elapsed() < DIR_SIZE_CACHE_TTL {
            return bytes;
        }
    }
    let (bytes, _, _) = sum_instance_dir(path);
    if let Ok(mut cache) = dir_size_cache().lock() {
        cache.insert(path.to_path_buf(), (Instant::now(), bytes));
    }
    bytes
}

fn list_worlds(saves: &Path, with_sizes: bool) -> Result<Vec<WorldEntry>, LauncherError> {
    let mut out = Vec::new();
    for entry in std::fs::read_dir(saves)
        .map_err(|err| crate::error::io_at(saves, err))?
        .flatten()
    {
        let dir = entry.path();
        let level_dat = dir.join("level.dat");
        if !dir.join("region").is_dir() && !level_dat.is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        let modified = std::fs::metadata(&level_dat)
            .ok()
            .and_then(|meta| meta.modified().ok())
            .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|duration| duration.as_secs() as i64)
            .unwrap_or_else(|| 0);
        out.push(WorldEntry {
            name,
            path: plain_path(&dir).display().to_string(),
            // Walking a large world just to show its size in the "recent worlds"
            // list would stall the home screen on the first launch, so the caller
            // can skip it (sizes are still computed for the Worlds tab).
            size: if with_sizes { cached_dir_size(&dir) } else { 0 },
            modified,
            icon: cached_icon(&dir.join("icon.png")),
        });
    }
    // Most recently played first: the Overview offers it as "continue".
    out.sort_by(|a, b| {
        b.modified
            .cmp(&a.modified)
            .then_with(|| a.name.cmp(&b.name))
    });
    Ok(out)
}

/// Saved worlds of an instance (`<instance>/saves/*` with a `level.dat`).
/// Pass `sizes: false` when the size column is not shown (recent worlds on Home).
#[tauri::command]
pub async fn wm_instance_worlds(
    state: State<'_, AppState>,
    id: String,
    sizes: Option<bool>,
) -> Result<Vec<WorldEntry>, LauncherError> {
    if !crate::domain::instance_id_is_safe(&id) {
        return Err(LauncherError::Message("unsafe instance id".into()));
    }
    let saves = state.paths.instance_dir(&id).join("saves");
    let with_sizes = sizes.unwrap_or(true);
    drop(state);
    run_blocking(move || list_worlds(&saves, with_sizes)).await
}

/// Copy a world folder from anywhere on disk into `<instance>/saves`. An
/// existing world of the same name is never overwritten.
#[tauri::command]
pub async fn wm_import_world(
    state: State<'_, AppState>,
    instance_id: String,
    path: String,
) -> Result<String, LauncherError> {
    if !crate::domain::instance_id_is_safe(&instance_id) {
        return Err(LauncherError::Message("unsafe instance id".into()));
    }
    let source = PathBuf::from(path.trim());
    if !source.is_dir() || !source.join("level.dat").is_file() {
        return Err(LauncherError::Message(
            "selected folder is not a Minecraft world (level.dat is missing)".into(),
        ));
    }
    let saves = state.paths.instance_dir(&instance_id).join("saves");
    drop(state);
    run_blocking(move || {
        std::fs::create_dir_all(&saves).map_err(|err| crate::error::io_at(&saves, err))?;
        let name = source
            .file_name()
            .map(|value| value.to_string_lossy().into_owned())
            .unwrap_or_else(|| "world".into());
        if !valid_file_name(&name) {
            return Err(LauncherError::Message("invalid world folder name".into()));
        }
        let mut dest = saves.join(&name);
        if dest.exists() {
            dest = saves.join(format!(
                "{name}-{}",
                &uuid::Uuid::new_v4().simple().to_string()[..6]
            ));
        }
        copy_tree(&source, &dest)?;
        Ok(plain_path(&dest).display().to_string())
    })
    .await
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowseListing {
    pub path: String,
    pub parent: Option<String>,
    pub home: Option<String>,
    pub launcher_root: String,
    pub entries: Vec<serde_json::Value>,
}

/// Read-only listing for the built-in file browser. Any folder may be browsed
/// (users pick mods, worlds and skins wherever they are); writing stays
/// restricted to the launcher folder.
#[tauri::command]
pub async fn wm_browse(
    state: State<'_, AppState>,
    path: Option<String>,
) -> Result<BrowseListing, LauncherError> {
    let root = state.paths.root.clone();
    drop(state);
    let requested = path
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    run_blocking(move || {
        let home = dirs::home_dir();
        let target = match requested {
            Some(value) => PathBuf::from(value),
            None => home.clone().unwrap_or_else(|| root.clone()),
        };
        let target = if target.is_dir() {
            target
        } else {
            target
                .parent()
                .filter(|parent| parent.is_dir())
                .map(Path::to_path_buf)
                .unwrap_or(target)
        };
        if !target.is_dir() {
            return Err(LauncherError::Message(format!(
                "folder not found: {}",
                target.display()
            )));
        }
        let entries = list_dir(&target)?;
        let parent = target
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
            .map(|parent| plain_path(parent).display().to_string());
        Ok(BrowseListing {
            path: plain_path(&target).display().to_string(),
            parent,
            home: home.map(|value| value.display().to_string()),
            launcher_root: plain_path(&root).display().to_string(),
            entries,
        })
    })
    .await
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileChunk {
    pub size: u64,
    pub offset: u64,
    pub length: u64,
    pub eof: bool,
    /// base64
    pub data: String,
}

/// A base64 chunk of any readable file: the built-in file browser streams
/// picks (mods, worlds, skins) through it.
#[tauri::command]
pub async fn wm_read_file_chunk(
    path: String,
    offset: u64,
    length: Option<u64>,
) -> Result<FileChunk, LauncherError> {
    let path = PathBuf::from(path.trim());
    run_blocking(move || {
        use std::io::{Read, Seek, SeekFrom};
        let mut file = std::fs::File::open(&path).map_err(|err| crate::error::io_at(&path, err))?;
        let size = file
            .metadata()
            .map_err(|err| crate::error::io_at(&path, err))?
            .len();
        let want = length.unwrap_or(64 * 1024).clamp(1, 1024 * 1024) as usize;
        let start = offset.min(size);
        file.seek(SeekFrom::Start(start))
            .map_err(|err| crate::error::io_at(&path, err))?;
        let mut buffer = vec![0u8; want];
        let mut filled = 0usize;
        while filled < want {
            match file.read(&mut buffer[filled..]) {
                Ok(0) => break,
                Ok(read) => filled += read,
                Err(err) if err.kind() == std::io::ErrorKind::Interrupted => continue,
                Err(err) => return Err(crate::error::io_at(&path, err)),
            }
        }
        Ok(FileChunk {
            size,
            offset: start,
            length: filled as u64,
            eof: start + filled as u64 >= size,
            data: base64::engine::general_purpose::STANDARD.encode(&buffer[..filled]),
        })
    })
    .await
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct InstanceOverview {
    pub id: String,
    pub name: String,
    pub game_version: String,
    pub loader: String,
    pub loader_version: Option<String>,
    pub path: String,
    pub icon: Option<String>,
    pub running: bool,
    pub total_playtime_ms: u64,
    pub last_played: u64,
    pub pinned: bool,
    pub folder_id: Option<String>,
    pub section_id: Option<String>,
}

type IconCache = Mutex<HashMap<PathBuf, (u128, u64, Option<String>)>>;

fn icon_cache() -> &'static IconCache {
    static CACHE: OnceLock<IconCache> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Drop a cached icon so the next read serves freshly written bytes
/// (replacing an icon with a file of the same size must never show the old one).
pub(crate) fn invalidate_icon_cache(path: &Path) {
    if let Ok(mut cache) = icon_cache().lock() {
        cache.remove(path);
    }
}

/// Icons are needed on every library refresh; the data URL is kept while the
/// file's size and modification time stay the same.
fn cached_icon(path: &Path) -> Option<String> {
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() || meta.len() == 0 || meta.len() > MAX_IMAGE_BYTES {
        return None;
    }
    let modified = meta
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    if let Some((at, len, url)) = icon_cache()
        .lock()
        .ok()
        .and_then(|cache| cache.get(path).cloned())
    {
        if at == modified && len == meta.len() {
            return url;
        }
    }
    let url = crate::content::file_data_url(path);
    if let Ok(mut cache) = icon_cache().lock() {
        cache.insert(path.to_path_buf(), (modified, meta.len(), url.clone()));
    }
    url
}

/// Start timestamp (ms since the Unix epoch) of the oldest live Java process of an
/// instance, 0 when it is not running. Used to adopt games that survived a launcher restart
/// with their real start time so playtime stays exact.
#[tauri::command]
pub fn instance_running_since(state: State<'_, AppState>, id: String) -> u64 {
    if !crate::domain::instance_id_is_safe(&id) {
        return 0;
    }
    let dir = state.paths.instance_dir(&id);
    crate::launch::running_started_ms(&dir).unwrap_or(0)
}

/// Last known activity of an instance (mtime of logs/latest.log in ms since the Unix epoch).
/// Used to close an open session when the launcher was closed while the game kept running.
#[tauri::command]
pub fn instance_last_activity(state: State<'_, AppState>, id: String) -> u64 {
    if !crate::domain::instance_id_is_safe(&id) {
        return 0;
    }
    let log = state
        .paths
        .instance_dir(&id)
        .join("logs")
        .join("latest.log");
    std::fs::metadata(log)
        .ok()
        .and_then(|meta| meta.modified().ok())
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|elapsed| elapsed.as_millis() as u64)
        .unwrap_or(0)
}

/// Everything the library screen needs in one call: instances with their
/// folder, icon and running state. It replaces the former per-instance chain
/// `instance_is_running` → `instance_full_path` ×2 → `read_image_data_url`.
#[tauri::command]
pub async fn wm_overview(
    state: State<'_, AppState>,
) -> Result<Vec<InstanceOverview>, LauncherError> {
    let cache = state.cache.clone();
    let paths = state.paths.clone();
    let games = state.games.clone();
    drop(state);
    let records = cache.list_instances().await?;
    let dirs: Vec<(String, std::path::PathBuf)> = records
        .iter()
        .map(|record| (record.id.clone(), paths.instance_dir(&record.id)))
        .collect();
    let untracked = records.iter().any(|record| !games.contains(&record.id));
    let external = if untracked {
        crate::launch::find_running_instances(&dirs)
    } else {
        std::collections::HashSet::new()
    };
    let running: Vec<bool> = records
        .iter()
        .map(|record| games.contains(&record.id) || external.contains(&record.id))
        .collect();
    run_blocking(move || {
        Ok(records
            .into_iter()
            .zip(running)
            .map(|(record, running)| {
                let root = paths.instance_dir(&record.id);
                let options = crate::content::read_options(&root);
                let unsigned = |key: &str| -> u64 {
                    options
                        .get(key)
                        .and_then(|value| {
                            value
                                .as_u64()
                                .or_else(|| value.as_i64().map(|n| n.max(0) as u64))
                        })
                        .unwrap_or(0)
                };
                let play_seconds = unsigned("recentTimePlayed");
                let last_played_seconds = unsigned("lastPlayed");
                let pinned = options
                    .get("pinned")
                    .and_then(|value| value.as_bool())
                    .unwrap_or(false);
                let folder_id = options
                    .get("folderId")
                    .and_then(|value| value.as_str())
                    .map(str::trim)
                    .filter(|value| !value.is_empty())
                    .map(str::to_string);
                let section_id = options
                    .get("sectionId")
                    .and_then(|value| value.as_str())
                    .map(str::trim)
                    .filter(|value| !value.is_empty())
                    .map(str::to_string);
                InstanceOverview {
                    path: plain_path(&root).display().to_string(),
                    icon: cached_icon(&root.join("icon.png")),
                    id: record.id,
                    name: record.name,
                    game_version: record.game_version,
                    loader: record.loader.as_str().to_string(),
                    loader_version: record.loader_version,
                    running,
                    total_playtime_ms: play_seconds.saturating_mul(1000),
                    last_played: last_played_seconds.saturating_mul(1000),
                    pinned,
                    folder_id,
                    section_id,
                }
            })
            .collect())
    })
    .await
}

#[tauri::command]
pub fn open_external(url: String) -> Result<(), LauncherError> {
    crate::window::open_with_os(&url)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GalleryIcon {
    pub path: String,
    pub data_url: String,
}

fn push_gallery_dir(dir: &Path, out: &mut Vec<GalleryIcon>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let ext = path
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if !matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "webp" | "gif") {
            continue;
        }
        let Some(data_url) = crate::content::file_data_url(&path) else {
            continue;
        };
        out.push(GalleryIcon {
            path: path.display().to_string(),
            data_url,
        });
    }
}

#[tauri::command]
pub fn list_icon_gallery(state: State<'_, AppState>) -> Vec<GalleryIcon> {
    let mut out = Vec::new();
    let mut dirs = vec![
        state.paths.root.join("icon-gallery"),
        state.paths.root.join("pack-icons"),
    ];
    if let Some(local) = dirs::data_local_dir() {
        let extra = local.join("WinModing").join("icon-gallery");
        if extra != dirs[0] {
            dirs.push(extra);
        }
    }
    for dir in dirs {
        push_gallery_dir(&dir, &mut out);
    }
    out.sort_by(|a, b| a.path.cmp(&b.path));
    out.dedup_by(|a, b| a.path == b.path);
    out.truncate(80);
    out
}

#[tauri::command]
pub fn read_image_data_url(path: String) -> Result<String, LauncherError> {
    let path = PathBuf::from(path);
    let ext = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "webp" | "gif") {
        return Err(LauncherError::Message("unsupported image type".into()));
    }
    crate::content::read_image_file_data_url(&path)
        .ok_or_else(|| LauncherError::Message("could not read image".into()))
}

fn safe_player_name(username: &str) -> Option<String> {
    let name = username.trim();
    if name.is_empty() || name.len() > 16 {
        return None;
    }
    if !name
        .chars()
        .all(|ch| ch.is_ascii_alphanumeric() || ch == '_')
    {
        return None;
    }
    Some(name.to_string())
}

fn normalize_uuid(raw: &str) -> Option<String> {
    let hex: String = raw.chars().filter(|ch| ch.is_ascii_hexdigit()).collect();
    if hex.len() != 32 {
        return None;
    }
    Some(hex.to_ascii_lowercase())
}

fn face_urls(name: &str, uuid: Option<&str>) -> Vec<String> {
    let mut urls = Vec::new();
    // Millida head renderer by nick — same source that used to work for offline too.
    urls.push(format!(
        "https://api.millida.net/v2/heads/avatar/{name}?size=64"
    ));
    urls.push(format!(
        "https://api.millida.net/v2/heads/avatar/{name}?size=128"
    ));
    // Full skin → we crop locally (better than a wrong default Steve stub).
    urls.push(format!("https://api.millida.net/v2/heads/skin/{name}"));
    if let Some(id) = uuid {
        urls.push(format!("https://mc-heads.net/avatar/{id}/64"));
        urls.push(format!("https://crafthead.net/avatar/{id}/64"));
        urls.push(format!(
            "https://crafatar.com/avatars/{id}?size=64&overlay=true"
        ));
        urls.push(format!("https://minotar.net/helm/{id}/64"));
    }
    urls.push(format!("https://mc-heads.net/avatar/{name}/64"));
    urls.push(format!("https://crafthead.net/avatar/{name}/64"));
    urls.push(format!("https://minotar.net/helm/{name}/64"));
    urls.push(format!(
        "https://crafatar.com/avatars/{name}?size=64&overlay=true"
    ));
    // RF-friendly relay for hosts that are often blocked.
    let mut with_relay = Vec::new();
    for url in &urls {
        if url.contains("api.millida.net") {
            with_relay.push(url.clone());
            continue;
        }
        with_relay.push(format!(
            "https://api.millida.net/v2/launcher/dl?url={}",
            urlencoding::encode(url)
        ));
        with_relay.push(url.clone());
    }
    with_relay
}

async fn fetch_one_face(http: &HttpPool, url: &str) -> Option<Vec<u8>> {
    let bytes = http.get_bytes(url).await.ok()?;
    if bytes.len() <= 64 || bytes.len() >= 2 * 1024 * 1024 {
        return None;
    }
    if !bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        return None;
    }
    // Millida /heads/skin returns a full skin texture — crop the head.
    if url.contains("/heads/skin/") {
        return crate::facegen::face_from_skin_png(&bytes);
    }
    Some(bytes)
}

async fn fetch_face_bytes(http: &HttpPool, urls: &[String]) -> Option<Vec<u8>> {
    // Sequential: first hit wins. Parallel races often returned a default Steve
    // stub from a slower mirror before the real Millida head arrived.
    for url in urls {
        if let Some(bytes) = fetch_one_face(http, url).await {
            return Some(bytes);
        }
    }
    None
}

fn face_data_url(bytes: &[u8]) -> String {
    format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    )
}

fn write_avatar_cache(cache_dir: &Path, cache_key: &str, bytes: &[u8]) {
    if bytes.len() < 64 {
        return;
    }
    let _ = std::fs::create_dir_all(cache_dir);
    let _ = std::fs::write(cache_dir.join(format!("{cache_key}.png")), bytes);
    // Marker so we never treat a procedural stub as a permanent head.
    let _ = std::fs::write(cache_dir.join(format!("{cache_key}.real3")), b"1");
}

fn cached_real_face(cache_dir: &Path, cache_key: &str) -> Option<String> {
    let cache = cache_dir.join(format!("{cache_key}.png"));
    let marker = cache_dir.join(format!("{cache_key}.real3"));
    if !cache.is_file() || !marker.is_file() {
        return None;
    }
    if std::fs::metadata(&cache)
        .map(|m| m.len() < 64)
        .unwrap_or(true)
    {
        return None;
    }
    crate::content::file_data_url(&cache)
}

/// Real faces are refreshed from the account every few hours so a changed skin shows up.
fn avatar_cache_fresh(cache_dir: &Path, cache_key: &str) -> bool {
    let marker = cache_dir.join(format!("{cache_key}.real3"));
    std::fs::metadata(marker)
        .and_then(|meta| meta.modified())
        .ok()
        .and_then(|time| time.elapsed().ok())
        .map(|age| age < std::time::Duration::from_secs(6 * 3600))
        .unwrap_or(false)
}

/// Only use a wardrobe skin that is clearly tied to this player (ms-<uuid> / name).
fn face_from_local_wardrobe(root: &Path, name: &str, uuid: Option<&str>) -> Option<Vec<u8>> {
    let skins = crate::skins::list_textures(root, "skins").ok()?;
    let name_l = name.to_ascii_lowercase();
    let uuid_l = uuid.map(|u| u.to_ascii_lowercase()).unwrap_or_default();
    for entry in skins {
        let file_l = entry.file.to_ascii_lowercase();
        let title_l = entry.name.to_ascii_lowercase();
        let owned = (!uuid_l.is_empty() && file_l.contains(&uuid_l[..uuid_l.len().min(8)]))
            || title_l == name_l
            || file_l.starts_with(&format!("{name_l}-"))
            || file_l.starts_with(&format!("ms-{name_l}"));
        if !owned {
            continue;
        }
        let raw = entry.data.rsplit(',').next().unwrap_or(&entry.data);
        let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(raw.trim()) else {
            continue;
        };
        if let Some(face) = crate::facegen::face_from_skin_png(&bytes) {
            return Some(face);
        }
    }
    None
}

fn persist_ms_skin(root: &Path, uuid: &str, skin_bytes: &[u8]) {
    let data = face_data_url(skin_bytes);
    let name = format!("ms-{}", &uuid[..uuid.len().min(8)]);
    let _ = crate::skins::save_texture(root, "skins", &name, &data, false);
}

async fn download_skin_png(http: &HttpPool, skin_url: &str) -> Option<Vec<u8>> {
    let mut urls = vec![skin_url.to_string()];
    urls.push(format!(
        "https://api.millida.net/v2/launcher/dl?url={}",
        urlencoding::encode(skin_url)
    ));
    for url in urls {
        if let Ok(bytes) = http.get_bytes(&url).await {
            if bytes.starts_with(&[0x89, b'P', b'N', b'G']) && bytes.len() > 64 {
                return Some(bytes);
            }
        }
    }
    None
}

async fn face_from_microsoft_session(
    http: &HttpPool,
    root: &Path,
    token: &str,
    uuid_hint: Option<&str>,
) -> Option<Vec<u8>> {
    let profile = crate::skins::ms_profile(http, token).await.ok()?;
    let skin_url = profile.get("skin")?.as_str()?.trim();
    if skin_url.is_empty() {
        return None;
    }
    let skin_bytes = download_skin_png(http, skin_url).await?;
    let uuid = uuid_hint
        .map(str::to_string)
        .or_else(|| {
            profile
                .get("uuid")
                .and_then(|v| v.as_str())
                .and_then(normalize_uuid)
        })
        .unwrap_or_else(|| "player".into());
    persist_ms_skin(root, &uuid, &skin_bytes);
    crate::facegen::face_from_skin_png(&skin_bytes)
}

fn decode_skin_data_url(data: &str) -> Option<Vec<u8>> {
    let raw = data.rsplit(',').next().unwrap_or(data);
    base64::engine::general_purpose::STANDARD
        .decode(raw.trim())
        .ok()
        .filter(|b| b.starts_with(&[0x89, b'P', b'N', b'G']) && b.len() > 64)
}

/// Persist a head cropped from a skin the UI already loaded (Skins editor / MS profile).
#[tauri::command]
pub fn player_face_remember(
    state: State<'_, AppState>,
    username: String,
    uuid: Option<String>,
    skin_data: String,
) -> Result<(), LauncherError> {
    let Some(name) = safe_player_name(&username).or_else(|| {
        let fallback = username.trim();
        if fallback.is_empty() {
            None
        } else {
            Some(fallback.chars().take(16).collect())
        }
    }) else {
        return Ok(());
    };
    let uuid = uuid.as_deref().and_then(normalize_uuid);
    let cache_key = uuid.clone().unwrap_or_else(|| name.to_ascii_lowercase());
    let Some(skin_bytes) = decode_skin_data_url(&skin_data) else {
        return Ok(());
    };
    let Some(face) = crate::facegen::face_from_skin_png(&skin_bytes) else {
        return Ok(());
    };
    persist_ms_skin(&state.paths.root, &cache_key, &skin_bytes);
    write_avatar_cache(&state.paths.root.join("avatars"), &cache_key, &face);
    Ok(())
}

#[tauri::command]
pub async fn player_face(
    state: State<'_, AppState>,
    username: String,
    uuid: Option<String>,
) -> Result<String, LauncherError> {
    let Some(name) = safe_player_name(&username) else {
        return Ok(String::new());
    };
    let uuid = uuid.as_deref().and_then(normalize_uuid);
    let cache_key = uuid.clone().unwrap_or_else(|| name.to_ascii_lowercase());
    let root = state.paths.root.clone();
    let cache_dir = root.join("avatars");

    // 1) Real head already saved for THIS nick/uuid — reused while fresh or as a fallback.
    let cached = cached_real_face(&cache_dir, &cache_key);
    if let Some(url) = cached.as_ref() {
        if avatar_cache_fresh(&cache_dir, &cache_key) {
            return Ok(url.clone());
        }
    }

    let http = state.http.clone();
    let cache = state.cache.clone();
    let accounts = cache.list_accounts().await.unwrap_or_default();
    drop(state);

    let ms_account = accounts
        .iter()
        .find(|account| {
            account.kind == "microsoft"
                && (account.username.eq_ignore_ascii_case(&name)
                    || uuid
                        .as_ref()
                        .map(|id| normalize_uuid(&account.uuid).as_ref() == Some(id))
                        .unwrap_or(false))
        })
        .cloned();

    // 2) Wardrobe skin that belongs to this player only (never a random shared skin).
    // Microsoft players skip this when a refresh is due, so a new in-game skin can be fetched.
    if ms_account.is_none() {
        if let Some(face) = face_from_local_wardrobe(&root, &name, uuid.as_deref()) {
            write_avatar_cache(&cache_dir, &cache_key, &face);
            return Ok(face_data_url(&face));
        }
    }

    // 3) Matching Microsoft account only → official skin URL → crop + remember.
    // Refresh an expired Minecraft JWT before asking Mojang for the profile/skin.
    let mut bytes = None;
    if let Some(account) = ms_account {
        if account.access_token.len() >= 32 && account.access_token != "0" {
            let fresh = match crate::auth::ensure_microsoft_fresh(&http, account.clone()).await {
                Ok(value) => {
                    if value.access_token != account.access_token
                        || value.refresh_token != account.refresh_token
                        || value.expires_unix != account.expires_unix
                    {
                        let _ = cache.upsert_account(value.clone()).await;
                    }
                    value
                }
                Err(_) => account.clone(),
            };
            let hint = normalize_uuid(&fresh.uuid);
            bytes = face_from_microsoft_session(&http, &root, &fresh.access_token, hint.as_deref())
                .await;
            if bytes.is_none() {
                if let Ok(fresh_http) = http.refresh_proxies() {
                    bytes = face_from_microsoft_session(
                        &fresh_http,
                        &root,
                        &fresh.access_token,
                        hint.as_deref(),
                    )
                    .await;
                }
            }
        }
    }

    // 4) By nickname for everyone (microsoft miss, offline, ely) — Millida heads / CDN.
    if bytes.is_none() {
        let urls = face_urls(&name, uuid.as_deref());
        bytes = fetch_face_bytes(&http, &urls).await;
        if bytes.is_none() {
            if let Ok(fresh) = http.refresh_proxies() {
                bytes = fetch_face_bytes(&fresh, &urls).await;
            }
        }
    }

    if let Some(face) = bytes {
        write_avatar_cache(&cache_dir, &cache_key, &face);
        return Ok(face_data_url(&face));
    }
    if let Some(url) = cached {
        return Ok(url);
    }

    // Last resort — unique local stub, never written as a "real" avatar.
    let seed = uuid.unwrap_or_else(|| name.to_ascii_lowercase());
    let stub = crate::facegen::procedural_face_png(&seed);
    if stub.len() < 64 {
        return Ok(String::new());
    }
    Ok(face_data_url(&stub))
}

fn media_cache_name(url: &str) -> String {
    let mut hasher = Md5::new();
    hasher.update(url.as_bytes());
    format!("{:x}.bin", hasher.finalize())
}

fn guess_media_mime(bytes: &[u8]) -> &'static str {
    if bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        "image/png"
    } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        "image/jpeg"
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else if bytes.starts_with(b"GIF8") {
        "image/gif"
    } else {
        "application/octet-stream"
    }
}

/// Fetch catalog icons / media through the same RF-aware pool (forgecdn → Millida dl).
#[tauri::command]
pub async fn proxy_media(state: State<'_, AppState>, url: String) -> Result<String, LauncherError> {
    let raw = url.trim();
    if raw.is_empty() {
        return Ok(String::new());
    }
    if raw.starts_with("data:image") {
        return Ok(raw.to_string());
    }
    assert_trusted_https(raw)?;
    let cache_dir = state.paths.root.join("media-cache");
    let cache = cache_dir.join(media_cache_name(raw));
    if cache.is_file() {
        if let Ok(bytes) = std::fs::read(&cache) {
            if bytes.len() > 32 && bytes.len() < 4 * 1024 * 1024 {
                let mime = guess_media_mime(&bytes);
                return Ok(format!(
                    "data:{mime};base64,{}",
                    base64::engine::general_purpose::STANDARD.encode(bytes)
                ));
            }
        }
    }
    let http = state.http.clone();
    drop(state);
    let bytes = http.get_bytes(raw).await?;
    if bytes.len() <= 32 || bytes.len() >= 4 * 1024 * 1024 {
        return Ok(String::new());
    }
    let _ = std::fs::create_dir_all(&cache_dir);
    let _ = std::fs::write(&cache, &bytes);
    let mime = guess_media_mime(&bytes);
    Ok(format!(
        "data:{mime};base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

fn oauth_percent_decode(raw: &str) -> String {
    let bytes = raw.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b'%' if i + 2 < bytes.len() => {
                let hi = (bytes[i + 1] as char).to_digit(16);
                let lo = (bytes[i + 2] as char).to_digit(16);
                if let (Some(hi), Some(lo)) = (hi, lo) {
                    out.push((hi * 16 + lo) as u8);
                    i += 3;
                } else {
                    out.push(bytes[i]);
                    i += 1;
                }
            }
            b => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Receives the OAuth redirect from the browser on a loopback port and returns its query params.
#[tauri::command]
pub async fn wm_oauth_listen(
    port: Option<u16>,
    timeout_secs: Option<u64>,
) -> Result<serde_json::Value, LauncherError> {
    let port = port.filter(|p| *p > 0).unwrap_or(38471);
    let timeout = std::time::Duration::from_secs(timeout_secs.unwrap_or(180).clamp(15, 600));
    tokio::task::spawn_blocking(move || -> Result<serde_json::Value, LauncherError> {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind(("127.0.0.1", port)).map_err(|err| {
            LauncherError::Message(format!(
                "Не удалось открыть локальный порт {port} для входа: {err}"
            ))
        })?;
        listener
            .set_nonblocking(true)
            .map_err(|err| LauncherError::Message(err.to_string()))?;
        let deadline = std::time::Instant::now() + timeout;
        loop {
            if std::time::Instant::now() >= deadline {
                return Err(LauncherError::Message(
                    "Время ожидания входа через Modrinth истекло".into(),
                ));
            }
            match listener.accept() {
                Ok((mut stream, _)) => {
                    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(5)));
                    let mut buf = Vec::with_capacity(2048);
                    let mut chunk = [0u8; 2048];
                    loop {
                        match stream.read(&mut chunk) {
                            Ok(0) => break,
                            Ok(n) => {
                                buf.extend_from_slice(&chunk[..n]);
                                // Read the whole request head: the browser may split the
                                // query string across TCP packets.
                                if buf.windows(4).any(|w| w == &b"\r\n\r\n"[..]) || buf.len() >= 16 * 1024 {
                                    break;
                                }
                            }
                            Err(err)
                                if err.kind() == std::io::ErrorKind::WouldBlock
                                    || err.kind() == std::io::ErrorKind::TimedOut =>
                            {
                                break;
                            }
                            Err(_) => break,
                        }
                    }
                    let text = String::from_utf8_lossy(&buf);
                    // Пустое/оборванное соединение (speculative connect браузера) —
                    // ждём настоящий запрос, а не отвечаем на "/" как на редирект.
                    if text.trim().is_empty() {
                        continue;
                    }
                    let first = text.lines().next().unwrap_or("");
                    let target = first.split_whitespace().nth(1).unwrap_or("/");
                    let path_part = target.split('?').next().unwrap_or("");
                    // "/" is the Modrinth launcher sign-in redirect (?code=...), "/callback" is OAuth.
                    if path_part != "/callback" && path_part != "/" {
                        let _ = stream.write_all(
                            b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                        );
                        let _ = stream.flush();
                        continue;
                    }
                    let query = target.split_once('?').map(|(_, q)| q).unwrap_or("");
                    let mut params = serde_json::Map::new();
                    for pair in query.split('&') {
                        if pair.is_empty() {
                            continue;
                        }
                        let (key, value) = pair.split_once('=').unwrap_or((pair, ""));
                        params.insert(
                            oauth_percent_decode(key),
                            serde_json::Value::String(oauth_percent_decode(value)),
                        );
                    }
                    let body = "<!doctype html><html><head><meta charset=\"utf-8\"><title>WinModing</title></head><body style=\"font-family:Segoe UI,Arial,sans-serif;background:#0f1110;color:#ecefed;display:flex;align-items:center;justify-content:center;height:100vh;margin:0\"><div style=\"text-align:center\"><h2 style=\"color:#4da878\">Вход через Modrinth завершён</h2><p>Можно закрыть эту вкладку и вернуться в WinModing.</p></div></body></html>";
                    let response = format!(
                        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                        body.len(),
                        body
                    );
                    let _ = stream.write_all(response.as_bytes());
                    let _ = stream.flush();
                    return Ok(serde_json::Value::Object(params));
                }
                Err(err) if err.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(std::time::Duration::from_millis(80));
                }
                Err(err) => return Err(LauncherError::Message(err.to_string())),
            }
        }
    })
    .await
    .map_err(|err| LauncherError::Message(err.to_string()))?
}

#[tauri::command]
pub async fn list_recommended_servers(
    state: State<'_, AppState>,
    query: Option<String>,
    limit: Option<u32>,
    offset: Option<u32>,
    sort: Option<String>,
    category: Option<String>,
    version: Option<String>,
) -> Result<crate::servers_catalog::ServersPage, LauncherError> {
    let http = state.http.clone();
    drop(state);
    crate::servers_catalog::list_recommended_servers(
        &http,
        query.unwrap_or_default(),
        limit,
        offset,
        sort,
        category,
        version,
    )
    .await
}

#[tauri::command]
pub async fn server_status(
    _state: State<'_, AppState>,
    address: String,
) -> Result<serde_json::Value, LauncherError> {
    let addr = address.trim().to_string();
    if addr.is_empty() || addr.len() > 128 {
        return Ok(serde_json::json!({ "online": false }));
    }
    let safe: String = addr
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '.' | '-' | ':' | '_'))
        .collect();
    if safe.is_empty() || safe != addr {
        return Ok(serde_json::json!({ "online": false }));
    }
    // Native SLP — mcsrvstat.us / mcstatus.io are often blocked in RF.
    Ok(crate::server_ping::ping_java(&safe).await)
}

/// Download a new WinModing.exe and schedule replace after exit (portable AppData install).
#[tauri::command]
pub async fn install_launcher_update(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    url: String,
) -> Result<String, LauncherError> {
    assert_trusted_https(&url)?;
    let current = std::env::current_exe()
        .map_err(|err| LauncherError::Message(format!("cannot locate running exe: {err}")))?;
    let dir = current
        .parent()
        .map(Path::to_path_buf)
        .unwrap_or_else(|| state.paths.root.clone());
    let staged = dir.join("WinModing.exe.new");
    let bak = dir.join("WinModing.exe.bak");
    let target = dir.join("WinModing.exe");
    let http = state.http.clone();
    drop(state);
    http.download_to(&url, &staged).await?;
    if !staged.is_file() {
        return Err(LauncherError::Message("update download failed".into()));
    }

    #[cfg(windows)]
    {
        let script = dir.join("winmoding-apply-update.cmd");
        let body = format!(
            "@echo off\r\n\
             ping -n 3 127.0.0.1 >nul\r\n\
             if exist \"{bak}\" del /f /q \"{bak}\"\r\n\
             if exist \"{target}\" move /y \"{target}\" \"{bak}\" >nul\r\n\
             move /y \"{staged}\" \"{target}\" >nul\r\n\
             start \"\" \"{target}\"\r\n\
             del /f /q \"%~f0\"\r\n",
            bak = bak.display(),
            target = target.display(),
            staged = staged.display(),
        );
        std::fs::write(&script, body).map_err(|err| crate::error::io_at(&script, err))?;
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &script.display().to_string()])
            .spawn()
            .map_err(|err| LauncherError::Message(format!("could not schedule update: {err}")))?;
        app.exit(0);
        Ok(target.display().to_string())
    }

    #[cfg(not(windows))]
    {
        let _ = (app, bak, target);
        Err(LauncherError::Message(
            "self-update is only supported on Windows".into(),
        ))
    }
}
