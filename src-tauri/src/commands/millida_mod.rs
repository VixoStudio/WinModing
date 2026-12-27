//! Install and update the official Millida mod (skins, cosmetics and the Visuals presets).
//!
//! The version list and jars come from the Millida CDN (https://cdn.millida.net/mod). A variant is
//! picked by the instance's loader and Minecraft version, the jar is downloaded into the launcher
//! cache, verified by SHA-256 from the manifest and copied into the instance's `mods` folder. Old
//! `millida-mod-*.jar` files are removed only after the new jar is in place.

use std::path::Path;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::Value;
use tauri::State;

use crate::cache::MetadataCache;
use crate::domain::{instance_id_is_safe, ContentHash, InstanceRecord};
use crate::error::{io_at, LauncherError};
use crate::net::HttpPool;
use crate::state::AppState;

const MANIFEST_URL: &str = "https://cdn.millida.net/mod/variants.json";
const MOD_BASE: &str = "https://cdn.millida.net/mod";
const FILE_PREFIX: &str = "millida-mod-";
const FABRIC_API_PROJECT: &str = "fabric-api";
/// Fabric API publishes its jars for the `fabric` loader; Quilt runs the same jar.
const FABRIC_API_LOADER: &str = "fabric";
const MANIFEST_TTL: Duration = Duration::from_secs(300);
const SUPPORTED_LOADERS: [&str; 4] = ["fabric", "quilt", "forge", "neoforge"];

static MANIFEST_CACHE: OnceLock<Mutex<Option<(Instant, Value)>>> = OnceLock::new();

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MillidaModStatus {
    /// The mod has a variant for this loader + Minecraft version.
    pub supported: bool,
    pub loader: String,
    pub mc_version: String,
    /// File name of the active jar in `mods/`, empty when the mod is not installed.
    pub installed: String,
    pub installed_version: String,
    /// File name of the jar the manifest offers for this build.
    pub available: String,
    pub version: String,
    pub variant: String,
    pub sha256: String,
    pub size: u64,
    /// Fabric API is present in `mods/` (the Millida mod needs it on Fabric/Quilt).
    pub fabric_api: bool,
    /// The installed jar is the current manifest artifact and all required dependencies are present.
    pub fresh: bool,
    pub reason: String,
}

fn mod_base_allowed(base: &str) -> bool {
    let b = base.trim_end_matches('/');
    b == MOD_BASE || (b.starts_with(&format!("{MOD_BASE}/")) && !b.contains(".."))
}

fn version_key(version: &str) -> Vec<u32> {
    version
        .split(|c: char| !c.is_ascii_digit())
        .filter(|part| !part.is_empty())
        .filter_map(|part| part.parse::<u32>().ok())
        .collect()
}

fn version_at_least(version: &str, bound: &str) -> bool {
    version_key(version) >= version_key(bound)
}

fn version_below(version: &str, bound: &str) -> bool {
    version_key(version) < version_key(bound)
}

fn is_prerelease(game_version: &str) -> bool {
    game_version.chars().any(|c| c.is_ascii_alphabetic())
}

fn variant_fits(variant: &Value, game_version: &str, loader: &str) -> bool {
    let loaders = variant["loaders"].as_array().cloned().unwrap_or_default();
    if !loaders.iter().any(|l| l.as_str() == Some(loader)) {
        return false;
    }
    let from = variant["minecraft"]["from"].as_str().unwrap_or("");
    if !from.is_empty() && !version_at_least(game_version, from) {
        return false;
    }
    match variant["minecraft"]["to"].as_str() {
        Some(to) if !to.is_empty() => version_below(game_version, to),
        _ => true,
    }
}

fn cached_manifest() -> Option<Value> {
    let lock = MANIFEST_CACHE.get_or_init(|| Mutex::new(None));
    let guard = lock.lock().ok()?;
    guard
        .as_ref()
        .filter(|(at, _)| at.elapsed() < MANIFEST_TTL)
        .map(|(_, value)| value.clone())
}

fn store_manifest(value: &Value) {
    if let Ok(mut guard) = MANIFEST_CACHE.get_or_init(|| Mutex::new(None)).lock() {
        *guard = Some((Instant::now(), value.clone()));
    }
}

async fn fetch_manifest(http: &HttpPool, force: bool) -> Result<Value, LauncherError> {
    if !force {
        if let Some(value) = cached_manifest() {
            return Ok(value);
        }
    }
    let text = http.cloud_get_text(MANIFEST_URL).await?;
    let value: Value = serde_json::from_str(&text).map_err(|err| {
        LauncherError::Message(format!("Список версий мода Millida повреждён: {err}"))
    })?;
    if value.get("variants").and_then(Value::as_array).is_none() {
        return Err(LauncherError::Message(
            "В списке версий мода Millida нет вариантов".into(),
        ));
    }
    store_manifest(&value);
    Ok(value)
}

/// Same file naming rules as the Millida launcher: `millida-mod-*.jar` (also any jar that carries
/// `-millida-mod-` or `_millida-mod-` in its name) belongs to the mod and may be replaced.
/// Disabled copies (`*.jar.disabled`, produced by the content toggle) are recognised too.
fn is_millida_mod_file(name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    let base = n.strip_suffix(".disabled").unwrap_or(&n);
    base.ends_with(".jar")
        && (base.starts_with(FILE_PREFIX)
            || base.contains(&format!("-{FILE_PREFIX}"))
            || base.contains(&format!("_{FILE_PREFIX}")))
}

fn installed_jars(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(dir.join("mods"))
        .map(|entries| {
            entries
                .flatten()
                .filter(|entry| entry.path().is_file())
                .filter_map(|entry| entry.file_name().into_string().ok())
                .filter(|name| is_millida_mod_file(name))
                .collect()
        })
        .unwrap_or_default();
    names.sort();
    names
}

/// Deletes every Millida jar (active or disabled) in `mods/` except `keep`. Returns the names that
/// could not be removed (for example, when a jar is locked by a running game).
fn requires_fabric_api(loader: &str) -> bool {
    matches!(loader, "fabric" | "quilt")
}

fn is_fabric_api_file(name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    n.ends_with(".jar") && (n.starts_with("fabric-api") || n.starts_with("fabric_api"))
}

fn has_fabric_api(dir: &Path) -> bool {
    std::fs::read_dir(dir.join("mods"))
        .map(|entries| {
            entries.flatten().any(|entry| {
                entry.path().is_file()
                    && entry
                        .file_name()
                        .to_str()
                        .map(is_fabric_api_file)
                        .unwrap_or(false)
            })
        })
        .unwrap_or(false)
}

fn cleanup_millida_jars(dir: &Path, keep: &str) -> Vec<String> {
    let mut failed = Vec::new();
    let mods = dir.join("mods");
    let Ok(entries) = std::fs::read_dir(&mods) else {
        return failed;
    };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if name != keep && is_millida_mod_file(&name) {
            if let Err(err) = std::fs::remove_file(entry.path()) {
                failed.push(format!("{name}: {err}"));
            }
        }
    }
    failed
}

/// Drops the cached manifest (used by "clear cache" and before a forced re-check).
pub(crate) fn invalidate_manifest_cache() {
    if let Ok(mut guard) = MANIFEST_CACHE.get_or_init(|| Mutex::new(None)).lock() {
        *guard = None;
    }
}

fn jar_version(name: &str) -> String {
    name.trim_end_matches(".disabled")
        .trim_end_matches(".jar")
        .split('-')
        .next_back()
        .unwrap_or("")
        .to_string()
}

fn status_for(record: &InstanceRecord, dir: &Path, manifest: &Value) -> MillidaModStatus {
    let loader = record.loader.as_str().to_string();
    let mc = record.game_version.clone();
    let version = manifest["version"].as_str().unwrap_or("").to_string();
    let jars = installed_jars(dir);
    let has_disabled = jars.iter().any(|name| name.ends_with(".disabled"));
    let active: Vec<String> = jars
        .iter()
        .filter(|name| !name.ends_with(".disabled"))
        .cloned()
        .collect();
    let mut status = MillidaModStatus {
        supported: false,
        loader: loader.clone(),
        mc_version: mc.clone(),
        installed: active.first().cloned().unwrap_or_default(),
        installed_version: String::new(),
        available: String::new(),
        version: version.clone(),
        variant: String::new(),
        sha256: String::new(),
        size: 0,
        fabric_api: has_fabric_api(dir),
        fresh: false,
        reason: String::new(),
    };
    if !SUPPORTED_LOADERS.contains(&loader.as_str()) {
        status.reason = if loader == "vanilla" {
            "Мод Millida не работает в Vanilla-сборках — нужна сборка Fabric, Quilt, Forge или NeoForge".into()
        } else if loader == "horizon" {
            "Сборки Horizon (Rust) не поддерживаются модом Millida".into()
        } else {
            format!("Мод Millida не поддерживает загрузчик {loader}")
        };
        status.installed_version = jar_version(&status.installed);
        return status;
    }
    if is_prerelease(&mc) {
        status.reason = format!(
            "Minecraft {mc} — предварительная версия, мод Millida для неё не устанавливается"
        );
        status.installed_version = jar_version(&status.installed);
        return status;
    }
    let variant = manifest["variants"]
        .as_array()
        .and_then(|variants| variants.iter().find(|v| variant_fits(v, &mc, &loader)));
    let Some(variant) = variant else {
        status.reason = format!("Для {loader} {mc} мод Millida пока недоступен");
        status.installed_version = jar_version(&status.installed);
        return status;
    };
    let artifact = variant["artifact"]
        .as_str()
        .unwrap_or("")
        .replace("{version}", &version);
    let sha256 = variant["sha256"]
        .as_str()
        .unwrap_or("")
        .to_ascii_lowercase();
    if artifact.is_empty()
        || sha256.len() != 64
        || !sha256.chars().all(|c| c.is_ascii_hexdigit())
        || !artifact.ends_with(".jar")
        || !artifact.starts_with(FILE_PREFIX)
        || artifact.contains('/')
        || artifact.contains('\\')
        || artifact.contains("..")
    {
        status.reason = "В списке версий мода Millida некорректные данные".into();
        status.installed_version = jar_version(&status.installed);
        return status;
    }
    status.supported = true;
    status.available = artifact.clone();
    status.sha256 = sha256;
    status.size = variant["size"].as_u64().unwrap_or(0);
    status.variant = variant["id"].as_str().unwrap_or("").to_string();
    let has_available = active.iter().any(|name| name == &artifact);
    if has_available {
        status.installed = artifact.clone();
    } else if let Some(first) = active.first() {
        status.installed = first.clone();
    }
    status.installed_version = jar_version(&status.installed);
    // Fresh only when the offered jar is the single Millida file in `mods/`, has no old/disabled
    // copies and (on Fabric/Quilt) Fabric API is present.
    let has_extra = active.len() > 1 || has_disabled;
    let needs_fabric_api = requires_fabric_api(&loader);
    let fabric_api_ok = !needs_fabric_api || status.fabric_api;
    status.fresh = has_available && !has_extra && fabric_api_ok;
    let mut problems: Vec<&str> = Vec::new();
    if has_extra {
        problems.push("рядом остались старые копии");
    }
    if !fabric_api_ok {
        problems.push("не хватает Fabric API");
    }
    status.reason = if status.fresh {
        format!("Мод Millida {version} установлен и готов к работе")
    } else if has_available && !problems.is_empty() {
        format!(
            "Мод Millida {version} установлен, но {} — нажмите «Обновить мод», чтобы всё догрузить и почистить",
            problems.join(" и ")
        )
    } else if status.installed.is_empty() && has_disabled {
        format!(
            "Мод Millida {version} отключён (файл .disabled) — установите заново, чтобы включить"
        )
    } else if status.installed.is_empty() {
        if needs_fabric_api && !status.fabric_api {
            format!(
                "Мод Millida {version} не установлен — мод и Fabric API скачаются автоматически при выборе набора"
            )
        } else {
            format!(
                "Мод Millida {version} не установлен — скачается автоматически при выборе набора"
            )
        }
    } else {
        format!(
            "Установлен мод Millida {} — доступно обновление до {version}",
            status.installed_version
        )
    };
    status
}

async fn load_record(
    cache: &MetadataCache,
    instance_id: &str,
) -> Result<InstanceRecord, LauncherError> {
    if !instance_id_is_safe(instance_id) {
        return Err(LauncherError::Message("Некорректный id сборки".into()));
    }
    cache
        .get_instance(instance_id)
        .await?
        .ok_or_else(|| LauncherError::Message("Сборка не найдена".into()))
}

/// What the Millida mod looks like for an instance: installed jar, offered version and whether the
/// build is supported at all.
#[tauri::command]
pub async fn millida_mod_status(
    state: State<'_, AppState>,
    instance_id: String,
) -> Result<MillidaModStatus, LauncherError> {
    let cache = state.cache.clone();
    let paths = state.paths.clone();
    let http = state.http.clone();
    drop(state);
    let record = load_record(&cache, &instance_id).await?;
    let manifest = fetch_manifest(&http, false).await?;
    let dir = paths.instance_dir(&instance_id);
    Ok(status_for(&record, &dir, &manifest))
}

/// Downloads, verifies and installs the Millida mod for an instance. Returns the updated status.
#[tauri::command]
pub async fn millida_mod_install(
    state: State<'_, AppState>,
    instance_id: String,
) -> Result<MillidaModStatus, LauncherError> {
    let cache = state.cache.clone();
    let paths = state.paths.clone();
    let http = state.http.clone();
    drop(state);
    let record = load_record(&cache, &instance_id).await?;
    let manifest = fetch_manifest(&http, true).await?;
    let dir = paths.instance_dir(&instance_id);
    let status = status_for(&record, &dir, &manifest);
    if !status.supported {
        return Err(LauncherError::Message(if status.reason.is_empty() {
            "Мод Millida недоступен для этой сборки".into()
        } else {
            status.reason.clone()
        }));
    }
    let mods_dir = dir.join("mods");
    let has_wanted = installed_jars(&dir)
        .iter()
        .any(|name| name == &status.available);
    if !has_wanted {
        let base = manifest["baseUrl"]
            .as_str()
            .filter(|base| mod_base_allowed(base))
            .unwrap_or(MOD_BASE)
            .trim_end_matches('/');
        let url = format!("{base}/{}", status.available);
        let cache_dir = paths.root.join("cache").join("millida-mod");
        tokio::fs::create_dir_all(&cache_dir)
            .await
            .map_err(|err| io_at(&cache_dir, err))?;
        let cached = cache_dir.join(&status.available);
        http.download_verified(&url, &cached, &ContentHash::sha256(status.sha256.clone()))
            .await
            .map_err(|err| {
                LauncherError::Message(format!("Не удалось скачать мод Millida: {err}"))
            })?;
        tokio::fs::create_dir_all(&mods_dir)
            .await
            .map_err(|err| io_at(&mods_dir, err))?;
        let tmp = mods_dir.join(format!(".{}.tmp", status.available));
        if let Err(err) = tokio::fs::copy(&cached, &tmp).await {
            let _ = tokio::fs::remove_file(&tmp).await;
            return Err(io_at(&tmp, err));
        }
        let final_path = mods_dir.join(&status.available);
        if final_path.exists() {
            let _ = tokio::fs::remove_file(&final_path).await;
        }
        if let Err(err) = tokio::fs::rename(&tmp, &final_path).await {
            let _ = tokio::fs::remove_file(&tmp).await;
            return Err(io_at(&final_path, err));
        }
    }
    // Remove every other Millida copy (old versions and disabled duplicates) only after the new jar is in place.
    let failed = cleanup_millida_jars(&dir, &status.available);
    // The Millida mod needs Fabric API on Fabric/Quilt: download it from Modrinth when missing.
    if requires_fabric_api(record.loader.as_str()) && !has_fabric_api(&dir) {
        // Drop stale index entries for jars deleted outside the launcher, otherwise the Modrinth
        // installer considers Fabric API already installed and skips downloading the jar.
        let _ = crate::content::list_installed(&paths, &instance_id);
        crate::content::install_modrinth(
            &http,
            &cache,
            &paths,
            &instance_id,
            FABRIC_API_PROJECT,
            None,
            &record.game_version,
            FABRIC_API_LOADER,
            "mod",
        )
        .await
        .map_err(|err| {
            LauncherError::Message(format!(
                "Не удалось установить Fabric API для мода Millida: {err}"
            ))
        })?;
    }
    let final_status = status_for(&record, &dir, &manifest);
    if !final_status.fresh {
        if !failed.is_empty() {
            return Err(LauncherError::Message(format!(
                "Не удалось удалить старые копии мода Millida: {}",
                failed.join("; ")
            )));
        }
        if requires_fabric_api(record.loader.as_str()) && !has_fabric_api(&dir) {
            return Err(LauncherError::Message(
                "Не удалось установить Fabric API для мода Millida: файл не появился в папке mods"
                    .into(),
            ));
        }
        return Err(LauncherError::Message(if final_status.reason.is_empty() {
            "Мод Millida установлен не полностью".into()
        } else {
            final_status.reason.clone()
        }));
    }
    Ok(final_status)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_the_variant_for_the_build_and_checks_windows() {
        let manifest = serde_json::json!({
            "version": "0.3.35",
            "variants": [
                { "id": "fabric-1.21.11", "loaders": ["fabric", "quilt"], "minecraft": { "from": "1.21.11", "to": "26.1" }, "artifact": "millida-mod-fabric-1.21.11-{version}.jar", "sha256": "a".repeat(64), "size": 10 }
            ]
        });
        let v = &manifest["variants"][0];
        assert!(variant_fits(v, "1.21.11", "fabric"));
        assert!(variant_fits(v, "1.21.11", "quilt"));
        assert!(!variant_fits(v, "1.21.11", "forge"));
        assert!(!variant_fits(v, "1.21.10", "fabric"));
        assert!(!variant_fits(v, "26.1", "fabric"));
    }

    #[test]
    fn trims_only_the_official_cdn() {
        assert!(mod_base_allowed("https://cdn.millida.net/mod"));
        assert!(mod_base_allowed("https://cdn.millida.net/mod/"));
        assert!(mod_base_allowed("https://cdn.millida.net/mod/sub"));
        assert!(!mod_base_allowed("https://evil.example/mod"));
        assert!(!mod_base_allowed("https://cdn.millida.net/mod/../evil"));
    }

    #[test]
    fn extracts_version_from_jar_name() {
        assert_eq!(
            jar_version("millida-mod-fabric-1.21.11-0.3.35.jar"),
            "0.3.35"
        );
        assert_eq!(
            jar_version("test-millida-mod-fabric-1.21.11-0.3.35.jar"),
            "0.3.35"
        );
        assert_eq!(
            jar_version("fabric-api-0.141.7+1.21.11.jar"),
            "0.141.7+1.21.11"
        );
    }

    #[test]
    fn detects_millida_and_fabric_api_files() {
        assert!(is_millida_mod_file("millida-mod-fabric-1.21.11-0.3.35.jar"));
        assert!(is_millida_mod_file(
            "millida-mod-fabric-1.21.11-0.3.35.jar.disabled"
        ));
        assert!(!is_millida_mod_file("fabric-api-0.141.7+1.21.11.jar"));
        assert!(is_fabric_api_file("fabric-api-0.141.7+1.21.11.jar"));
        assert!(is_fabric_api_file("fabric_api-0.92.0.jar"));
        assert!(!is_fabric_api_file(
            "fabric-api-0.141.7+1.21.11.jar.disabled"
        ));
        assert!(!is_fabric_api_file("sodium.jar"));
        assert!(requires_fabric_api("fabric"));
        assert!(requires_fabric_api("quilt"));
        assert!(!requires_fabric_api("forge"));
        assert!(!requires_fabric_api("neoforge"));
    }
}
