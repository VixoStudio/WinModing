use serde::{Deserialize, Serialize};

use crate::error::{io_at, LauncherError};
use crate::paths::AppPaths;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct HookSettings {
    pub pre_launch: Option<String>,
    pub wrapper: Option<String>,
    pub post_exit: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct LauncherSettings {
    pub memory_max: u64,
    pub extra_launch_args: Vec<String>,
    pub custom_env_vars: Vec<(String, String)>,
    pub hooks: HookSettings,
    pub force_fullscreen: bool,
    pub game_resolution: [u32; 2],
    pub hide_on_process_start: bool,
    pub discord_rpc: bool,
    /// In-game screenshot key written into `options.txt` (`key_key.screenshot`).
    #[serde(default)]
    pub screenshot_key: String,
    /// Optional custom Discord Application ID (e.g. own app named "WinModing").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub discord_client_id: Option<String>,
    pub java_paths: serde_json::Map<String, serde_json::Value>,
    pub show_both_catalogs: bool,
    /// `modrinth`, `curseforge`, or `both`.
    #[serde(default)]
    pub catalog_source: String,
    /// When catalog_source is both: `modrinth`, `curseforge`, or `both`.
    #[serde(default)]
    pub catalog_duplicate_pref: String,
    #[serde(default)]
    pub catalog_page_size: u32,
    #[serde(default)]
    pub max_concurrent_downloads: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_dir: Option<String>,
    /// Optional HTTP/SOCKS proxy for Microsoft auth & downloads when RU IP is blocked.
    /// Examples: `http://127.0.0.1:7890`, `socks5h://127.0.0.1:10808`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub network_proxy: Option<String>,
}

impl Default for LauncherSettings {
    fn default() -> Self {
        Self {
            memory_max: 4096,
            extra_launch_args: Vec::new(),
            custom_env_vars: Vec::new(),
            hooks: HookSettings::default(),
            force_fullscreen: false,
            game_resolution: [1280, 720],
            hide_on_process_start: false,
            discord_rpc: true,
            screenshot_key: "F2".into(),
            discord_client_id: None,
            java_paths: serde_json::Map::new(),
            show_both_catalogs: false,
            catalog_source: "modrinth".into(),
            catalog_duplicate_pref: "both".into(),
            catalog_page_size: 20,
            max_concurrent_downloads: 24,
            custom_dir: None,
            network_proxy: None,
        }
    }
}

fn settings_path(paths: &AppPaths) -> std::path::PathBuf {
    paths.root.join("winmoding.settings.json")
}

pub fn default_heap_mb() -> u64 {
    let total = crate::java::total_memory_mb().max(2048);
    (total / 4).clamp(1024, 16384)
}

pub fn load(paths: &AppPaths) -> LauncherSettings {
    let path = settings_path(paths);
    if !path.exists() {
        let mut value = LauncherSettings::default();
        value.memory_max = default_heap_mb();
        let _ = save(paths, &value);
        return value;
    }
    let mut settings = std::fs::read_to_string(&path)
        .ok()
        .and_then(|body| serde_json::from_str(&body).ok())
        .unwrap_or_else(|| {
            let mut value = LauncherSettings::default();
            value.memory_max = default_heap_mb();
            value
        });
    if settings.memory_max < 512 {
        settings.memory_max = default_heap_mb();
    }
    let mut dirty = false;
    if settings.catalog_source.trim().is_empty() {
        settings.catalog_source = if settings.show_both_catalogs {
            "both".into()
        } else {
            "modrinth".into()
        };
        dirty = true;
    }
    if settings.catalog_duplicate_pref.trim().is_empty() {
        settings.catalog_duplicate_pref = if settings.show_both_catalogs {
            "both".into()
        } else {
            "modrinth".into()
        };
        dirty = true;
    }
    if ![5, 10, 15, 20, 50, 100].contains(&settings.catalog_page_size) {
        settings.catalog_page_size = 20;
        dirty = true;
    }
    if !(1..=64).contains(&settings.max_concurrent_downloads) {
        settings.max_concurrent_downloads = 24;
        dirty = true;
    }
    settings.show_both_catalogs = settings.catalog_source.eq_ignore_ascii_case("both");
    const SCREENSHOT_KEYS: &[&str] = &[
        "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12",
    ];
    let normalized_key = settings.screenshot_key.trim().to_ascii_uppercase();
    let normalized_key = if SCREENSHOT_KEYS.contains(&normalized_key.as_str()) {
        normalized_key
    } else {
        "F2".to_string()
    };
    if normalized_key != settings.screenshot_key {
        settings.screenshot_key = normalized_key;
        dirty = true;
    }
    let original_discord_id = settings.discord_client_id.clone();
    let cleaned_discord_id = original_discord_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty() && value.chars().all(|ch| ch.is_ascii_digit()))
        .map(str::to_string);
    if cleaned_discord_id != original_discord_id {
        dirty = true;
    }
    settings.discord_client_id = cleaned_discord_id;
    if dirty {
        let _ = save(paths, &settings);
    }
    settings
}

pub fn save(paths: &AppPaths, settings: &LauncherSettings) -> Result<(), LauncherError> {
    let path = settings_path(paths);
    let body = serde_json::to_string_pretty(settings)
        .map_err(|err| LauncherError::Message(err.to_string()))?;
    std::fs::write(&path, body).map_err(|err| io_at(&path, err))
}

pub fn java_path_for(settings: &LauncherSettings, major: u32) -> Option<String> {
    let extract = |value: &serde_json::Value| -> Option<String> {
        value
            .get("path")
            .or(Some(value))
            .and_then(|value| value.as_str())
            .filter(|value| !value.is_empty())
            .map(str::to_string)
    };
    settings
        .java_paths
        .get(&major.to_string())
        .and_then(extract)
        .or_else(|| settings.java_paths.get("default").and_then(extract))
        .or_else(|| settings.java_paths.values().find_map(extract))
}
