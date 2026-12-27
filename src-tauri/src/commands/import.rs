//! Import profiles from other launchers (MultiMC / Prism, GDLauncher, ATLauncher, CurseForge).

use std::fs;
use std::path::{Path, PathBuf};

use serde_json::Value;
use tauri::{AppHandle, Emitter, State};

use crate::domain::{instance_id_is_safe, InstanceRecord, LoaderKind};
use crate::error::{io_at, LauncherError};
use crate::paths::ensure_instance_layout;
use crate::state::AppState;

use super::slug_id;

fn normalized_launcher(launcher: &str) -> String {
    launcher
        .trim()
        .to_ascii_lowercase()
        .replace([' ', '_', '-'], "")
}

fn env_path(var: &str) -> Option<PathBuf> {
    std::env::var_os(var)
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
}

pub fn default_launcher_path(launcher: &str) -> Option<PathBuf> {
    let appdata = env_path("APPDATA");
    let local = env_path("LOCALAPPDATA");
    let user = env_path("USERPROFILE");
    match normalized_launcher(launcher).as_str() {
        "multimc" => {
            let candidates = [
                appdata
                    .as_ref()
                    .map(|dir| dir.join("MultiMC").join("instances")),
                local
                    .as_ref()
                    .map(|dir| dir.join("MultiMC").join("instances")),
            ];
            candidates.into_iter().flatten().find(|path| path.is_dir())
        }
        "prismlauncher" | "prism" => {
            let candidates = [
                appdata
                    .as_ref()
                    .map(|dir| dir.join("PrismLauncher").join("instances")),
                local
                    .as_ref()
                    .map(|dir| dir.join("PrismLauncher").join("instances")),
            ];
            candidates.into_iter().flatten().find(|path| path.is_dir())
        }
        "gdlauncher" => {
            let candidates = [
                appdata
                    .as_ref()
                    .map(|dir| dir.join("gdlauncher_next").join("instances")),
                appdata
                    .as_ref()
                    .map(|dir| dir.join("gdlauncher").join("instances")),
                local
                    .as_ref()
                    .map(|dir| dir.join("Programs").join("GDLauncher").join("instances")),
            ];
            candidates.into_iter().flatten().find(|path| path.is_dir())
        }
        "atlauncher" => {
            let candidates = [
                appdata
                    .as_ref()
                    .map(|dir| dir.join("ATLauncher").join("Instances")),
                local
                    .as_ref()
                    .map(|dir| dir.join("ATLauncher").join("Instances")),
            ];
            candidates.into_iter().flatten().find(|path| path.is_dir())
        }
        "curseforge" | "curseforgeapp" => {
            let candidates = [
                user.as_ref()
                    .map(|dir| dir.join("curseforge").join("minecraft").join("Instances")),
                appdata
                    .as_ref()
                    .map(|dir| dir.join("CurseForge").join("minecraft").join("Instances")),
            ];
            candidates.into_iter().flatten().find(|path| path.is_dir())
        }
        _ => None,
    }
}

fn read_json(path: &Path) -> Option<Value> {
    let text = fs::read_to_string(path).ok()?;
    serde_json::from_str(&text).ok()
}

fn parse_loader_pair(id: &str) -> (String, Option<String>) {
    let trimmed = id.trim();
    if let Some((kind, version)) = trimmed.split_once('-') {
        (kind.to_ascii_lowercase(), Some(version.to_string()))
    } else if let Some((kind, version)) = trimmed.split_once(':') {
        (kind.to_ascii_lowercase(), Some(version.to_string()))
    } else {
        (trimmed.to_ascii_lowercase(), None)
    }
}

#[derive(Debug, Default)]
struct DetectedProfile {
    game_version: String,
    loader: String,
    loader_version: Option<String>,
    name: Option<String>,
}

fn detect_multimc(dir: &Path) -> Option<DetectedProfile> {
    let pack = read_json(&dir.join("mmc-pack.json"))?;
    let mut detected = DetectedProfile::default();
    let mut choose_loader = |kind: &str, version: Option<String>| {
        if detected.loader.is_empty() || detected.loader == "vanilla" {
            detected.loader = kind.to_string();
            detected.loader_version = version;
        }
    };
    for component in pack.get("components")?.as_array()? {
        let uid = component.get("uid").and_then(Value::as_str).unwrap_or("");
        let version = component
            .get("version")
            .and_then(Value::as_str)
            .map(str::to_string);
        match uid {
            "net.minecraft" => {
                if let Some(version) = version {
                    detected.game_version = version;
                }
            }
            "net.fabricmc.fabric-loader" => choose_loader("fabric", version),
            "org.quiltmc.quilt-loader" => choose_loader("quilt", version),
            "net.minecraftforge" => choose_loader("forge", version),
            "net.neoforged" | "net.neoforged.neoforge" => choose_loader("neoforge", version),
            _ => {}
        }
    }
    if detected.game_version.is_empty() {
        return None;
    }
    if detected.loader.is_empty() {
        detected.loader = "vanilla".into();
    }
    if let Ok(cfg) = fs::read_to_string(dir.join("instance.cfg")) {
        for line in cfg.lines() {
            if let Some(value) = line.strip_prefix("name=") {
                let value = value.trim();
                if !value.is_empty() {
                    detected.name = Some(value.to_string());
                }
            }
        }
    }
    Some(detected)
}

fn detect_curseforge(dir: &Path) -> Option<DetectedProfile> {
    let manifest = read_json(&dir.join("manifest.json"))?;
    let minecraft = manifest.get("minecraft")?;
    let game_version = minecraft
        .get("version")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string();
    if game_version.is_empty() {
        return None;
    }
    let mut loader = "vanilla".to_string();
    let mut loader_version = None;
    if let Some(entries) = minecraft.get("modLoaders").and_then(Value::as_array) {
        let primary = entries
            .iter()
            .find(|entry| entry.get("primary").and_then(Value::as_bool) == Some(true))
            .or_else(|| entries.first());
        if let Some(id) = primary
            .and_then(|entry| entry.get("id"))
            .and_then(Value::as_str)
        {
            let (kind, version) = parse_loader_pair(id);
            loader = if kind == "neo" {
                "neoforge".into()
            } else {
                kind
            };
            loader_version = version;
        }
    }
    Some(DetectedProfile {
        game_version,
        loader,
        loader_version,
        name: manifest
            .get("name")
            .and_then(Value::as_str)
            .map(str::to_string),
    })
}

fn detect_gdlauncher(dir: &Path) -> Option<DetectedProfile> {
    let json =
        read_json(&dir.join("instance.json")).or_else(|| read_json(&dir.join("config.json")))?;
    let game_version = json
        .get("mcVersion")
        .or_else(|| json.get("gameVersion"))
        .or_else(|| json.get("version"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string();
    if game_version.is_empty() {
        return None;
    }
    let mut loader = "vanilla".to_string();
    let mut loader_version = None;
    match json.get("loader") {
        Some(Value::Object(map)) => {
            let kind = map
                .get("type")
                .or_else(|| map.get("loader"))
                .and_then(Value::as_str)
                .unwrap_or("vanilla")
                .to_ascii_lowercase();
            loader = if kind == "neo" {
                "neoforge".into()
            } else {
                kind
            };
            loader_version = map
                .get("version")
                .or_else(|| map.get("loaderVersion"))
                .and_then(Value::as_str)
                .map(str::to_string);
        }
        Some(Value::String(kind)) => {
            loader = kind.to_ascii_lowercase();
            loader_version = json
                .get("loaderVersion")
                .and_then(Value::as_str)
                .map(str::to_string);
        }
        _ => {}
    }
    if loader.is_empty() {
        loader = "vanilla".into();
    }
    Some(DetectedProfile {
        game_version,
        loader,
        loader_version,
        name: json.get("name").and_then(Value::as_str).map(str::to_string),
    })
}

fn detect_atlauncher(dir: &Path) -> Option<DetectedProfile> {
    let json =
        read_json(&dir.join("instance.json")).or_else(|| read_json(&dir.join("Instance.json")))?;
    let game_version = json
        .get("version")
        .or_else(|| json.get("mcVersion"))
        .and_then(|value| match value {
            Value::String(text) => Some(text.clone()),
            Value::Object(map) => map
                .get("version")
                .or_else(|| map.get("id"))
                .and_then(Value::as_str)
                .map(str::to_string),
            _ => None,
        })
        .unwrap_or_default()
        .trim()
        .to_string();
    if game_version.is_empty() {
        return None;
    }
    let mut loader = "vanilla".to_string();
    let mut loader_version = None;
    if let Some(value) = json.get("loader") {
        match value {
            Value::Object(map) => {
                let kind = map
                    .get("type")
                    .or_else(|| map.get("loader"))
                    .and_then(Value::as_str)
                    .unwrap_or("vanilla")
                    .to_ascii_lowercase();
                loader = if kind == "neo" {
                    "neoforge".into()
                } else {
                    kind
                };
                loader_version = map
                    .get("version")
                    .and_then(Value::as_str)
                    .map(str::to_string);
            }
            Value::String(kind) if !kind.trim().is_empty() => {
                loader = kind.trim().to_ascii_lowercase();
                loader_version = json
                    .get("loaderVersion")
                    .and_then(Value::as_str)
                    .map(str::to_string);
            }
            _ => {}
        }
    }
    if loader.is_empty() {
        loader = "vanilla".into();
    }
    Some(DetectedProfile {
        game_version,
        loader,
        loader_version,
        name: json
            .get("name")
            .or_else(|| json.get("id"))
            .and_then(Value::as_str)
            .map(str::to_string),
    })
}

fn detect_profile(launcher: &str, dir: &Path) -> Option<DetectedProfile> {
    let variant = normalized_launcher(launcher);
    match variant.as_str() {
        "multimc" | "prismlauncher" | "prism" => detect_multimc(dir),
        "curseforge" | "curseforgeapp" => detect_curseforge(dir),
        "gdlauncher" => detect_gdlauncher(dir),
        "atlauncher" => detect_atlauncher(dir),
        _ => detect_multimc(dir)
            .or_else(|| detect_curseforge(dir))
            .or_else(|| detect_gdlauncher(dir))
            .or_else(|| detect_atlauncher(dir)),
    }
}

fn should_copy_dir(name: &str) -> bool {
    !matches!(
        name.to_ascii_lowercase().as_str(),
        "logs"
            | "crash-reports"
            | ".cache"
            | ".git"
            | "libraries"
            | "versions"
            | "natives"
            | "downloads"
            | "download"
            | ".fabric"
            | "pack-cache"
    )
}

fn copy_tree(source: &Path, dest: &Path, depth: usize) -> Result<(), LauncherError> {
    if depth > 12 || !source.is_dir() {
        return Ok(());
    }
    fs::create_dir_all(dest).map_err(|err| io_at(dest, err))?;
    for entry in fs::read_dir(source).map_err(|err| io_at(source, err))? {
        let Ok(entry) = entry else { continue };
        // Never follow symlinks or junctions into foreign folders while importing.
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        if file_type.is_symlink() {
            continue;
        }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        let target = dest.join(&name);
        if file_type.is_dir() {
            if should_copy_dir(&name) {
                copy_tree(&path, &target, depth + 1)?;
            }
        } else if file_type.is_file() {
            if name.eq_ignore_ascii_case("icon.png")
                || name.eq_ignore_ascii_case("instance.cfg")
                || name.eq_ignore_ascii_case("mmc-pack.json")
                || name.eq_ignore_ascii_case("manifest.json")
                || name.eq_ignore_ascii_case("instance.json")
            {
                continue;
            }
            let _ = fs::copy(&path, &target);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn import_default_launcher_path(launcher: String) -> Option<String> {
    default_launcher_path(&launcher).map(|path| path.display().to_string())
}

#[tauri::command]
pub fn import_list_instances(launcher: String, path: String) -> Result<Vec<String>, LauncherError> {
    let base = PathBuf::from(path.trim());
    if !base.is_dir() {
        return Err(LauncherError::Message(format!(
            "launcher folder not found: {}",
            base.display()
        )));
    }
    let mut names = Vec::new();
    for entry in fs::read_dir(&base).map_err(|err| io_at(&base, err))? {
        let Ok(entry) = entry else { continue };
        let profile = entry.path();
        if !profile.is_dir() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        if detect_profile(&launcher, &profile).is_some() {
            names.push(name);
        }
    }
    names.sort_by_key(|name| name.to_ascii_lowercase());
    Ok(names)
}

#[tauri::command]
pub async fn import_instance_from_launcher(
    app: AppHandle,
    state: State<'_, AppState>,
    launcher: String,
    path: String,
    profile: String,
) -> Result<InstanceRecord, LauncherError> {
    let base = PathBuf::from(path.trim());
    let profile_name = profile.trim();
    if profile_name.is_empty()
        || profile_name.contains('/')
        || profile_name.contains('\\')
        || profile_name == ".."
    {
        return Err(LauncherError::Message("invalid profile name".into()));
    }
    let source_dir = base.join(profile_name);
    if !source_dir.is_dir() {
        return Err(LauncherError::Message(format!(
            "profile folder not found: {}",
            source_dir.display()
        )));
    }
    let detected = detect_profile(&launcher, &source_dir).ok_or_else(|| {
        LauncherError::Message(format!(
            "could not detect the Minecraft version of \"{profile_name}\""
        ))
    })?;
    let loader_kind = LoaderKind::parse(&detected.loader);
    let raw_name = detected
        .name
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| profile_name.to_string());
    let name: String = raw_name.trim().chars().take(64).collect();
    if name.is_empty() {
        return Err(LauncherError::Message("profile name is empty".into()));
    }
    let id = slug_id(&name);
    if !instance_id_is_safe(&id) {
        return Err(LauncherError::Instance {
            id,
            reason: "generated id was rejected".into(),
        });
    }
    let dest = state.paths.instance_dir(&id);
    ensure_instance_layout(&dest)?;
    // Profiles run to gigabytes (saves, resource packs): copy on the blocking
    // pool so the async worker that drives IPC stays free.
    let copy_source = source_dir.clone();
    let copy_dest = dest.clone();
    let copied = tokio::task::spawn_blocking(move || copy_tree(&copy_source, &copy_dest, 0)).await;
    if let Err(err) = match copied {
        Ok(result) => result,
        Err(err) => Err(LauncherError::Message(err.to_string())),
    } {
        let _ = fs::remove_dir_all(&dest);
        return Err(err);
    }
    for icon_name in ["icon.png", "icon.jpg", "icon.jpeg", "icon.webp"] {
        let icon_src = source_dir.join(icon_name);
        if icon_src.is_file() {
            let _ = fs::copy(&icon_src, dest.join("icon.png"));
            break;
        }
    }
    let record = InstanceRecord {
        id,
        name,
        game_version: detected.game_version.trim().to_string(),
        loader: loader_kind,
        loader_version: detected.loader_version,
        java_major: None,
        created_unix: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|duration| duration.as_secs() as i64)
            .unwrap_or(0),
        sort_order: 0,
    };
    let cache = state.cache.clone();
    drop(state);
    if let Err(err) = cache.insert_instance(record.clone()).await {
        let _ = fs::remove_dir_all(&dest);
        return Err(err);
    }
    let _ = app.emit(
        "profile",
        serde_json::json!({
            "uuid": record.id,
            "name": record.name,
            "profile_path": record.id,
            "path": record.id,
            "event": "Created",
        }),
    );
    Ok(record)
}

/// One profile found in another launcher (no copying yet).
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportProfileInfo {
    pub key: String,
    pub root: String,
    pub name: String,
    pub loader: String,
    pub mc_version: String,
    pub icon: Option<String>,
}

fn profile_icon(dir: &Path) -> Option<String> {
    for name in ["icon.png", "icon.jpg", "icon.jpeg", "icon.webp"] {
        let path = dir.join(name);
        if path.is_file() {
            if let Some(url) = crate::content::file_data_url(&path) {
                return Some(url);
            }
        }
    }
    None
}

fn scan_profiles(launcher: &str, base: &Path) -> Vec<ImportProfileInfo> {
    let mut out = Vec::new();
    let Ok(entries) = fs::read_dir(base) else {
        return out;
    };
    for entry in entries.flatten() {
        let profile = entry.path();
        if !profile.is_dir() {
            continue;
        }
        let key = entry.file_name().to_string_lossy().into_owned();
        if key.starts_with('.') {
            continue;
        }
        let Some(detected) = detect_profile(launcher, &profile) else {
            continue;
        };
        let name = detected
            .name
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_else(|| key.clone());
        out.push(ImportProfileInfo {
            key,
            root: base.display().to_string(),
            name: name.trim().chars().take(64).collect(),
            loader: detected.loader,
            mc_version: detected.game_version,
            icon: profile_icon(&profile),
        });
    }
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    out
}

/// List profiles of another launcher with names, loader, Minecraft version and icon.
#[tauri::command]
pub fn import_scan(
    launcher: String,
    path: String,
) -> Result<Vec<ImportProfileInfo>, LauncherError> {
    let base = PathBuf::from(path.trim());
    if !base.is_dir() {
        return Err(LauncherError::Message(format!(
            "launcher folder not found: {}",
            base.display()
        )));
    }
    Ok(scan_profiles(&launcher, &base))
}

fn dir_size(dir: &Path, depth: usize) -> u64 {
    if depth > 16 {
        return 0;
    }
    let mut total = 0u64;
    let Ok(entries) = fs::read_dir(dir) else {
        return 0;
    };
    for entry in entries.flatten() {
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        if file_type.is_symlink() {
            continue;
        }
        if file_type.is_dir() {
            total = total.saturating_add(dir_size(&entry.path(), depth + 1));
        } else if let Ok(meta) = entry.metadata() {
            total = total.saturating_add(meta.len());
        }
    }
    total
}

/// Disk size of one foreign profile (for the import list).
#[tauri::command]
pub async fn import_profile_size(
    launcher: String,
    path: String,
    key: String,
) -> Result<u64, LauncherError> {
    let _ = launcher;
    let key = key.trim();
    if key.is_empty() || key.contains('/') || key.contains('\\') || key == ".." {
        return Err(LauncherError::Message("invalid profile name".into()));
    }
    let dir = PathBuf::from(path.trim()).join(key);
    if !dir.is_dir() {
        return Err(LauncherError::Message("profile folder not found".into()));
    }
    tokio::task::spawn_blocking(move || dir_size(&dir, 0))
        .await
        .map_err(|err| LauncherError::Message(err.to_string()))
}

/// Folder chosen by hand in the import dialog: figure out the launcher and list its profiles.
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportFolderScan {
    pub launcher: String,
    pub root: String,
    pub instances: Vec<ImportProfileInfo>,
}

const IMPORT_LAUNCHER_IDS: &[&str] = &[
    "prismlauncher",
    "multimc",
    "gdlauncher",
    "atlauncher",
    "curseforgeapp",
];

#[tauri::command]
pub fn import_detect_folder(path: String) -> Result<ImportFolderScan, LauncherError> {
    let picked = PathBuf::from(path.trim());
    if !picked.is_dir() {
        return Err(LauncherError::Message(format!(
            "folder not found: {}",
            picked.display()
        )));
    }
    // 1) The chosen folder itself is an instances directory.
    for launcher in IMPORT_LAUNCHER_IDS {
        let instances = scan_profiles(launcher, &picked);
        if !instances.is_empty() {
            return Ok(ImportFolderScan {
                launcher: (*launcher).to_string(),
                root: picked.display().to_string(),
                instances,
            });
        }
    }
    // 2) The chosen folder contains the instances directory (e.g. launcher data folder).
    if let Ok(entries) = fs::read_dir(&picked) {
        for entry in entries.flatten() {
            let sub = entry.path();
            if !sub.is_dir() {
                continue;
            }
            for launcher in IMPORT_LAUNCHER_IDS {
                let instances = scan_profiles(launcher, &sub);
                if !instances.is_empty() {
                    return Ok(ImportFolderScan {
                        launcher: (*launcher).to_string(),
                        root: sub.display().to_string(),
                        instances,
                    });
                }
            }
        }
    }
    // 3) A single profile folder was chosen: scan its parent.
    if let Some(parent) = picked.parent() {
        for launcher in IMPORT_LAUNCHER_IDS {
            let instances = scan_profiles(launcher, parent);
            if !instances.is_empty() {
                return Ok(ImportFolderScan {
                    launcher: (*launcher).to_string(),
                    root: parent.display().to_string(),
                    instances,
                });
            }
        }
    }
    Err(LauncherError::Message(
        "В выбранной папке не найдены сборки поддерживаемых лаунчеров".into(),
    ))
}
