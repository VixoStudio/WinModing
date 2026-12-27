//! Forge and NeoForge installer support with official sources + mirrors.
//!
//! Resolves loader versions from Maven metadata, downloads the official
//! installer jar and runs `java -jar <installer> --installClient <instance_dir>`.
//! The installer treats the instance as a `.minecraft` folder, so afterwards the
//! processed libraries (patched client + loader jars) are published into the
//! shared `meta/libraries` tree — the folder the game is pointed at through
//! `-DlibraryDirectory` — and the merged version document is stored at
//! `paths.loader_json(...)`.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use crate::domain::LoaderKind;
use crate::error::{io_at, LauncherError};

use crate::net::HttpPool;
use crate::paths::AppPaths;
use crate::protocol::{
    FABRIC_LOADER_META_MIRRORS, FORGE_MAVEN_METADATA_MIRRORS, NEOFORGE_MAVEN_METADATA_MIRRORS,
    QUILT_LOADER_META_MIRRORS,
};

/// Loader lists change a few times per year: a short in-memory cache keeps the
/// version dropdown and the installer flow from re-downloading Maven metadata
/// on every step (dropdown → create → install asked for it three times).
const CHOICES_TTL: Duration = Duration::from_secs(10 * 60);
/// The official installer downloads its processor libraries and patches the
/// client jar, which takes minutes on a slow link.
const INSTALL_TIMEOUT: Duration = Duration::from_secs(15 * 60);
/// Versions shown in the loader dropdown.
const CHOICE_LIMIT: usize = 12;

#[derive(Debug, Clone, serde::Deserialize)]
struct FabricLoaderEntry {
    loader: FabricLoaderMeta,
}

#[derive(Debug, Clone, serde::Deserialize)]
struct FabricLoaderMeta {
    version: String,
    #[serde(default)]
    stable: bool,
}

fn forge_installer_url(coordinate: &str) -> String {
    format!(
        "https://maven.minecraftforge.net/net/minecraftforge/forge/{coordinate}/forge-{coordinate}-installer.jar"
    )
}

fn neoforge_installer_url(version: &str) -> String {
    format!(
        "https://maven.neoforged.net/releases/net/neoforged/neoforge/{version}/neoforge-{version}-installer.jar"
    )
}

fn forge_coordinate(game_version: &str, version: &str) -> String {
    if version.starts_with(&format!("{game_version}-")) {
        version.to_string()
    } else {
        format!("{game_version}-{version}")
    }
}

/// NeoForge version lines mirror the Minecraft version: `1.20.1 -> 20.1.*`,
/// `1.21 -> 21.0.*`, and since the 2026 scheme `26.4.1 -> 26.4.1.*`.
/// A line must be exact — the former `1.21.* -> "21."` rule also matched
/// `21.11.*` (Minecraft 1.21.11) and offered it for 1.21.1.
fn neoforge_prefix(game_version: &str) -> Option<String> {
    let core = game_version.trim().split(['-', '+', ' ']).next()?.trim();
    let mut parts: Vec<u64> = Vec::new();
    for part in core.split('.') {
        if part.is_empty() || part.len() > 6 || !part.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        parts.push(part.parse().ok()?);
    }
    if parts.is_empty() || parts.len() > 3 {
        return None;
    }
    let legacy = parts[0] == 1;
    if legacy {
        parts.remove(0);
    }
    let width = if legacy { 2 } else { 3 };
    while parts.len() < width {
        parts.push(0);
    }
    Some(format!(
        "{}.",
        parts
            .iter()
            .map(u64::to_string)
            .collect::<Vec<_>>()
            .join(".")
    ))
}

/// Newest first: every numeric run of the version is compared as a number
/// (`1.20.1-47.4.100` → `[1, 20, 1, 47, 4, 100]`), so `47.4.100` really is
/// newer than `47.4.32`. Plain builds sort ahead of `-beta` / `-alpha`
/// pre-releases.
///
/// The former key only looked at the part before the first `-` (the Minecraft
/// version for Forge coordinates) and compared the rest as text: every Forge
/// build of one game version compared equal, so the order depended on the
/// order of the mirror (`47.4.4` was offered as newer than `47.4.32`).
fn version_key(value: &str) -> (Vec<u64>, bool) {
    let mut parts: Vec<u64> = Vec::new();
    let mut digits = String::new();
    for ch in value.chars() {
        if ch.is_ascii_digit() {
            digits.push(ch);
        } else if !digits.is_empty() {
            if let Ok(part) = digits.parse() {
                parts.push(part);
            }
            digits.clear();
        }
    }
    if !digits.is_empty() {
        if let Ok(part) = digits.parse() {
            parts.push(part);
        }
    }
    (parts, !value.contains(['-', '+']))
}

fn sort_versions_newest_first(versions: &mut Vec<String>) {
    versions.sort_by(|a, b| version_key(b).cmp(&version_key(a)).then_with(|| b.cmp(a)));
    versions.dedup();
}

async fn first_text(http: &HttpPool, urls: &[&str]) -> Option<String> {
    // Official source first, without relay proxies or route blacklists.
    // Maven XML metadata needs the raw fetch (get_text enforces JSON).
    let xml = urls.first().is_some_and(|u| u.ends_with(".xml"));
    for url in urls {
        if crate::protocol::assert_trusted_https(url).is_err() {
            continue;
        }
        let result = if xml {
            http.get_text_raw(url).await
        } else {
            http.get_text_direct(url).await
        };
        match result {
            Ok(text) if !text.trim().is_empty() => return Some(text),
            Ok(_) => {}
            Err(err) => log::warn!("loader metadata direct {url} failed: {err}"),
        }
    }
    for url in urls {
        if crate::protocol::assert_trusted_https(url).is_err() {
            continue;
        }
        // Mirrors need the same split: `get_text` only accepts JSON bodies, so
        // the NeoForge `maven-metadata.xml` copies were always rejected here.
        let result = if xml {
            http.get_text_raw(url).await
        } else {
            http.get_text(url, &[]).await
        };
        match result {
            Ok(text) if !text.trim().is_empty() => return Some(text),
            Ok(_) => {}
            Err(err) => log::warn!("loader metadata mirror {url} failed: {err}"),
        }
    }
    None
}

fn parse_forge_versions(text: &str, game_version: &str) -> Result<Vec<String>, LauncherError> {
    let map: Value = serde_json::from_str(text)
        .map_err(|err| LauncherError::Message(format!("invalid Forge metadata: {err}")))?;
    let prefix = format!("{game_version}-");
    let mut versions: Vec<String> = map
        .get(game_version)
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|item| match item {
            Value::String(s) => Some(s),
            Value::Number(n) => Some(n.to_string()),
            _ => None,
        })
        .filter(|version| version.starts_with(&prefix))
        .collect();
    sort_versions_newest_first(&mut versions);
    Ok(versions)
}

fn parse_neoforge_versions(text: &str, game_version: &str) -> Vec<String> {
    let lower = text.to_ascii_lowercase();
    if lower.contains("<!doctype") || lower.contains("<!entity") {
        return Vec::new();
    }
    let Some(prefix) = neoforge_prefix(game_version) else {
        return Vec::new();
    };
    let mut versions = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim();
        let Some(rest) = trimmed.strip_prefix("<version>") else {
            continue;
        };
        let Some(version) = rest.strip_suffix("</version>") else {
            continue;
        };
        let version = version.trim();
        if version.is_empty()
            || version.len() > 64
            || version.contains(['/', '\\', '<', '>', ' ', '"', '\''])
        {
            continue;
        }
        if version.starts_with(&prefix) {
            versions.push(version.to_string());
        }
    }
    sort_versions_newest_first(&mut versions);
    versions
}

fn newest_choices(
    versions: Vec<String>,
    title: &str,
    loader: &str,
    game_version: &str,
    installer_url: fn(&str) -> String,
) -> Result<Vec<Value>, LauncherError> {
    if versions.is_empty() {
        return Err(LauncherError::Message(format!(
            "no {title} release for Minecraft {game_version}"
        )));
    }
    Ok(versions
        .into_iter()
        .take(CHOICE_LIMIT)
        .map(|version| {
            json!({
                "loader": loader,
                "version": version,
                "installer_url": installer_url(&version),
            })
        })
        .collect())
}

async fn forge_choices(http: &HttpPool, game_version: &str) -> Result<Vec<Value>, LauncherError> {
    let text = first_text(http, FORGE_MAVEN_METADATA_MIRRORS)
        .await
        .ok_or_else(|| {
            LauncherError::Message("Forge maven-metadata.json unavailable on all mirrors".into())
        })?;
    let versions = parse_forge_versions(&text, game_version)?;
    newest_choices(
        versions,
        "Forge",
        "forge",
        game_version,
        forge_installer_url,
    )
}

async fn neoforge_choices(
    http: &HttpPool,
    game_version: &str,
) -> Result<Vec<Value>, LauncherError> {
    let text = first_text(http, NEOFORGE_MAVEN_METADATA_MIRRORS)
        .await
        .ok_or_else(|| {
            LauncherError::Message("NeoForge maven-metadata.xml unavailable on all mirrors".into())
        })?;
    let versions = parse_neoforge_versions(&text, game_version);
    newest_choices(
        versions,
        "NeoForge",
        "neoforge",
        game_version,
        neoforge_installer_url,
    )
}

async fn fabric_like_choices(
    http: &HttpPool,
    game_version: &str,
    loader: LoaderKind,
) -> Result<Vec<Value>, LauncherError> {
    let urls = match loader {
        LoaderKind::Quilt => QUILT_LOADER_META_MIRRORS,
        _ => FABRIC_LOADER_META_MIRRORS,
    };
    let mut last_err = None;
    for meta in urls {
        let url = format!("{meta}/{game_version}");
        if crate::protocol::assert_trusted_https(&url).is_err() {
            continue;
        }
        match http.get_json::<Vec<FabricLoaderEntry>>(&url, &[]).await {
            Ok(entries) => {
                let list: Vec<Value> = entries
                    .into_iter()
                    .filter(|e| e.loader.stable)
                    .take(CHOICE_LIMIT)
                    .map(|e| {
                        json!({
                            "loader": loader.as_str(),
                            "version": e.loader.version,
                            "installer_url": "",
                        })
                    })
                    .collect();
                if !list.is_empty() {
                    return Ok(list);
                }
            }
            Err(err) => last_err = Some(err),
        }
    }
    Err(last_err.unwrap_or_else(|| {
        LauncherError::Message(format!(
            "no {} loader for Minecraft {game_version}",
            loader.as_str()
        ))
    }))
}

type ChoicesCache = Mutex<HashMap<(LoaderKind, String), (Instant, Arc<Vec<Value>>)>>;

fn choices_cache() -> &'static ChoicesCache {
    static CACHE: OnceLock<ChoicesCache> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn cached_choices(loader: LoaderKind, game_version: &str) -> Option<Arc<Vec<Value>>> {
    let cache = choices_cache()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    cache
        .get(&(loader, game_version.to_string()))
        .filter(|(at, _)| at.elapsed() < CHOICES_TTL)
        .map(|(_, list)| list.clone())
}

pub async fn loader_choices(
    http: &HttpPool,
    loader: LoaderKind,
    game_version: &str,
) -> Result<Vec<Value>, LauncherError> {
    if let Some(cached) = cached_choices(loader, game_version) {
        return Ok((*cached).clone());
    }
    let fetched = match loader {
        LoaderKind::Forge => forge_choices(http, game_version).await,
        LoaderKind::NeoForge => neoforge_choices(http, game_version).await,
        LoaderKind::Quilt | LoaderKind::Fabric => {
            fabric_like_choices(http, game_version, loader).await
        }
        _ => Ok(Vec::new()),
    }?;
    // Only a successful, non-empty list is remembered, so a network failure
    // is retried on the next call instead of being served from the cache.
    if !fetched.is_empty() {
        if let Ok(mut cache) = choices_cache().lock() {
            cache.insert(
                (loader, game_version.to_string()),
                (Instant::now(), Arc::new(fetched.clone())),
            );
        }
    }
    Ok(fetched)
}

/// Canonical form used for the stored document: Forge keeps the
/// `"<mc>-<loader>"` prefix of Maven metadata even when the instance was
/// imported with a bare loader version (`47.4.32`).
pub fn normalize_loader_version(loader: LoaderKind, game_version: &str, version: &str) -> String {
    match loader {
        LoaderKind::Forge => forge_coordinate(game_version, version.trim()),
        _ => version.trim().to_string(),
    }
}

/// Folder name the official installer gives its generated version document
/// (`versions/1.20.1-forge-47.4.32/`, `versions/neoforge-21.1.268/`).
fn expected_generated_id(loader: LoaderKind, game_version: &str, version: &str) -> Option<String> {
    match loader {
        LoaderKind::Forge => {
            let short = version
                .strip_prefix(&format!("{game_version}-"))
                .unwrap_or(version);
            Some(format!("{game_version}-forge-{short}"))
        }
        LoaderKind::NeoForge => Some(format!("neoforge-{version}")),
        _ => None,
    }
}

fn modified_unix(path: &Path) -> i64 {
    std::fs::metadata(path)
        .ok()
        .and_then(|meta| meta.modified().ok())
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or(0)
}

/// The version document the installer wrote into the instance. An exact match
/// for the requested build wins; otherwise the most recent one for this loader
/// (the installer just ran for it).
fn find_generated_json(
    instance_dir: &Path,
    loader: LoaderKind,
    expected: Option<&str>,
) -> Option<(String, PathBuf)> {
    let versions = instance_dir.join("versions");
    let needle = match loader {
        LoaderKind::Forge => "forge",
        LoaderKind::NeoForge => "neoforge",
        _ => return None,
    };
    let mut newest: Option<(i64, String, PathBuf)> = None;
    for entry in std::fs::read_dir(&versions).ok()?.flatten() {
        let dir = entry.path();
        if !dir.is_dir() {
            continue;
        }
        let raw_name = entry.file_name().to_string_lossy().into_owned();
        let name = raw_name.to_ascii_lowercase();
        if !name.contains(needle) || (loader == LoaderKind::Forge && name.contains("neoforge")) {
            continue;
        }
        let json_path = dir.join(format!("{raw_name}.json"));
        if !json_path.is_file() {
            continue;
        }
        if expected.is_some_and(|id| id.eq_ignore_ascii_case(&name)) {
            return Some((raw_name, json_path));
        }
        let modified = modified_unix(&json_path);
        if newest.as_ref().map_or(true, |(at, _, _)| modified > *at) {
            newest = Some((modified, raw_name, json_path));
        }
    }
    newest.map(|(_, id, path)| (id, path))
}

/// Generated documents of another loader build left in the instance: they must
/// not be mistaken for the build being installed.
fn remove_stale_generated(instance_dir: &Path, loader: LoaderKind, expected: Option<&str>) {
    let versions = instance_dir.join("versions");
    let needle = match loader {
        LoaderKind::Forge => "forge",
        LoaderKind::NeoForge => "neoforge",
        _ => return,
    };
    let Ok(entries) = std::fs::read_dir(&versions) else {
        return;
    };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
        let generated =
            name.contains(needle) && !(loader == LoaderKind::Forge && name.contains("neoforge"));
        if !generated || expected.is_some_and(|id| id.eq_ignore_ascii_case(&name)) {
            continue;
        }
        let _ = std::fs::remove_dir_all(entry.path());
    }
}

/// Files the installer's processors leave behind that the running game never
/// loads (`*-slim.jar`, mappings, `.cache` markers).
fn is_processor_intermediate(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".cache")
        || lower.ends_with("-slim.jar")
        || lower.ends_with("-mappings.txt")
        || lower.ends_with("-mappings-merged.txt")
}

fn copy_tree_if_changed(source: &Path, dest: &Path, copied: &mut u64) -> Result<(), LauncherError> {
    let entries = std::fs::read_dir(source).map_err(|err| io_at(source, err))?;
    for entry in entries {
        let entry = entry.map_err(|err| io_at(source, err))?;
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        if path.is_dir() {
            copy_tree_if_changed(&path, &dest.join(&name), copied)?;
            continue;
        }
        if is_processor_intermediate(&name) {
            continue;
        }
        let target = dest.join(&name);
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        let unchanged = std::fs::metadata(&target)
            .map(|existing| existing.len() == meta.len())
            .unwrap_or(false);
        if unchanged {
            continue;
        }
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent).map_err(|err| io_at(parent, err))?;
        }
        std::fs::copy(&path, &target).map_err(|err| io_at(&target, err))?;
        *copied += 1;
    }
    Ok(())
}

/// FML loads the patched client and loader jars relative to the folder the
/// launcher passes as `-DlibraryDirectory` — the shared `meta/libraries`.
/// The installer writes them into `<instance>/libraries`, so they are published
/// (copied when missing or changed) from there.
async fn publish_processed_libraries(
    instance_dir: &Path,
    paths: &AppPaths,
) -> Result<u64, LauncherError> {
    let source = instance_dir.join("libraries");
    if !source.is_dir() {
        return Ok(0);
    }
    let dest = paths.libraries.clone();
    tokio::task::spawn_blocking(move || {
        let mut copied = 0u64;
        copy_tree_if_changed(&source, &dest, &mut copied)?;
        Ok(copied)
    })
    .await
    .map_err(|err| LauncherError::Message(format!("library sync task failed: {err}")))?
}

fn installer_leftovers(instance_dir: &Path) -> bool {
    instance_dir.join("libraries").is_dir() || instance_dir.join("versions").is_dir()
}

/// Remove everything the official installer dropped into the instance. It
/// treats the folder as a `.minecraft` directory, but WinModing keeps versions
/// and libraries in the shared `meta/` tree; a duplicate vanilla client jar
/// (`versions/<mc>/<mc>.jar`), processor libraries and a megabyte-sized
/// installer log must not stay in the profile.
fn clear_installer_leftovers(instance_dir: &Path, remove_profiles: bool) {
    let _ = std::fs::remove_dir_all(instance_dir.join("versions"));
    let _ = std::fs::remove_dir_all(instance_dir.join("libraries"));
    if remove_profiles {
        let _ = std::fs::remove_file(instance_dir.join("launcher_profiles.json"));
    }
    if let Ok(entries) = std::fs::read_dir(instance_dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.ends_with("-installer.jar.log")
                || (name.starts_with(".wm-") && name.ends_with("-installer.jar"))
            {
                let _ = std::fs::remove_file(entry.path());
            }
        }
    }
}

/// One install at a time per loader build (two instances of the same Forge
/// version must not run the installer into different folders simultaneously).
type InstallLocks = Mutex<HashMap<PathBuf, Arc<tokio::sync::Mutex<()>>>>;

fn install_locks() -> &'static InstallLocks {
    static LOCKS: OnceLock<InstallLocks> = OnceLock::new();
    LOCKS.get_or_init(|| Mutex::new(HashMap::new()))
}

async fn lock_install(json_path: &Path) -> tokio::sync::OwnedMutexGuard<()> {
    let lock = install_locks()
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .entry(json_path.to_path_buf())
        .or_insert_with(|| Arc::new(tokio::sync::Mutex::new(())))
        .clone();
    lock.lock_owned().await
}

/// Java required by documents that predate `javaVersion` (1.17–1.20.4 → 17,
/// 1.20.5+ and unknown/new version schemes → 21, older releases → 8).
fn legacy_java_major(game_version: &str) -> u32 {
    let mut parts = game_version.trim().split('.');
    let major = parts.next().and_then(|part| part.parse::<u32>().ok());
    let minor = parts.next().and_then(|part| part.parse::<u32>().ok());
    let patch = parts
        .next()
        .and_then(|part| part.parse::<u32>().ok())
        .unwrap_or(0);
    if major != Some(1) {
        return 21;
    }
    match minor {
        Some(0..=16) => 8,
        Some(17..=19) => 17,
        Some(20) if patch < 5 => 17,
        _ => 21,
    }
}

/// The installer runs its processors with the same Java the game needs
/// (taken from the vanilla document, so the 2026 scheme is covered too); the
/// oldest installed runtime that is not older than that is used, and a missing
/// runtime is downloaded the same way the game launch does.
async fn installer_runtime(
    http: &HttpPool,
    paths: &AppPaths,
    vanilla: &Value,
    game_version: &str,
) -> Result<crate::domain::JavaRuntime, LauncherError> {
    let preferred = vanilla
        .pointer("/javaVersion/majorVersion")
        .and_then(Value::as_u64)
        .map(|major| major as u32)
        .unwrap_or_else(|| legacy_java_major(game_version));
    let runtimes = crate::java::detect_java_runtimes()
        .await
        .unwrap_or_default();
    let picked = runtimes
        .iter()
        .filter(|runtime| runtime.major >= preferred)
        .min_by_key(|runtime| runtime.major)
        .cloned();
    match picked {
        Some(runtime) => Ok(runtime),
        None => crate::java::install_adoptium(http, paths, preferred).await,
    }
}

struct RemoveOnDrop(PathBuf);

impl Drop for RemoveOnDrop {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

fn file_tail(path: &Path, limit: usize) -> String {
    let Ok(text) = std::fs::read_to_string(path) else {
        return String::new();
    };
    let chars: Vec<char> = text.chars().collect();
    let start = chars.len().saturating_sub(limit);
    chars[start..].iter().collect()
}

/// Download and run the official Forge/NeoForge installer once, then store the
/// merged version document at `paths.loader_json(...)`.
///
/// A build whose document already exists returns immediately without touching
/// the network, so installed instances launch offline.
pub async fn ensure_installer(
    http: &HttpPool,
    paths: &AppPaths,
    instance_dir: &Path,
    game_version: &str,
    loader: LoaderKind,
    loader_version: Option<&str>,
) -> Result<String, LauncherError> {
    if !matches!(loader, LoaderKind::Forge | LoaderKind::NeoForge) {
        return Err(LauncherError::Message(
            "not a Maven installer loader".into(),
        ));
    }
    let version = match loader_version.map(str::trim).filter(|v| !v.is_empty()) {
        Some(v) => normalize_loader_version(loader, game_version, v),
        None => loader_choices(http, loader, game_version)
            .await?
            .first()
            .and_then(|c| c.get("version"))
            .and_then(Value::as_str)
            .map(str::to_string)
            .ok_or_else(|| {
                LauncherError::Message(format!(
                    "no {} loader for Minecraft {game_version}",
                    loader.as_str()
                ))
            })?,
    };
    let json_path = paths.loader_json(loader.as_str(), game_version, &version);

    // 1) Already installed: no network and no installer run.
    if json_path.is_file() {
        if installer_leftovers(instance_dir) {
            // Files from an interrupted (or older) install: publish and clean up once.
            let _guard = lock_install(&json_path).await;
            if json_path.is_file() && installer_leftovers(instance_dir) {
                publish_processed_libraries(instance_dir, paths).await?;
                clear_installer_leftovers(instance_dir, false);
            }
        }
        return Ok(version);
    }

    // 2) One install at a time for this loader build.
    let _guard = lock_install(&json_path).await;
    if json_path.is_file() {
        return Ok(version);
    }
    let vanilla =
        read_json(&paths.version_json(game_version)).map_err(|_| LauncherError::MissingAssets {
            detail: format!("Minecraft {game_version} is not installed"),
        })?;
    let expected_id = expected_generated_id(loader, game_version, &version);

    // 3) The installer already finished but its result was never published.
    if let Some((_, generated)) = find_generated_json(instance_dir, loader, expected_id.as_deref())
    {
        publish_install(&vanilla, &generated, &json_path, instance_dir, paths, false).await?;
        return Ok(version);
    }
    remove_stale_generated(instance_dir, loader, expected_id.as_deref());

    // 4) Download the official installer (checksum sidecar when the repo has one).
    let installer_url = match loader {
        LoaderKind::Forge => forge_installer_url(&version),
        LoaderKind::NeoForge => neoforge_installer_url(&version),
        _ => unreachable!("checked above"),
    };
    let installer_dir = paths.downloads_dir().join("installers");
    tokio::fs::create_dir_all(&installer_dir)
        .await
        .map_err(|err| io_at(&installer_dir, err))?;
    let safe = version.replace(['/', '\\', ':'], "_");
    let installer_path =
        installer_dir.join(format!("{}-{}-{}.jar", loader.as_str(), safe, game_version));
    if !installer_path.exists() {
        // Best-effort checksum via Maven .sha256 / .sha1 sidecars.
        let mut hash: Option<crate::domain::ContentHash> = None;
        for (suffix, algo) in [
            (".sha256", crate::domain::HashAlgo::Sha256),
            (".sha1", crate::domain::HashAlgo::Sha1),
        ] {
            let sidecar = format!("{installer_url}{suffix}");
            let text = if crate::protocol::assert_trusted_https(&sidecar).is_ok() {
                http.get_text_raw(&sidecar).await.ok()
            } else {
                None
            };
            if let Some(text) = text {
                let hex: String = text
                    .chars()
                    .filter(|c| c.is_ascii_hexdigit())
                    .take(64)
                    .collect();
                let want = match algo {
                    crate::domain::HashAlgo::Sha256 => 64,
                    crate::domain::HashAlgo::Sha1 => 40,
                    crate::domain::HashAlgo::Sha512 => 128,
                };
                if hex.len() == want {
                    hash = Some(crate::domain::ContentHash { algo, hex });
                    break;
                }
            }
        }
        match hash {
            Some(expected) => {
                http.download_verified(&installer_url, &installer_path, &expected)
                    .await?
            }
            None => {
                if http
                    .download_to_direct(&installer_url, &installer_path)
                    .await
                    .is_err()
                {
                    http.download_to(&installer_url, &installer_path).await?;
                }
            }
        }
    }

    // 5) Run `--installClient <instance_dir>` with a copy of the installer.
    let profiles = instance_dir.join("launcher_profiles.json");
    let created_profiles = !profiles.exists();
    if created_profiles {
        tokio::fs::write(&profiles, r#"{"profiles":{},"settings":{}}"#)
            .await
            .map_err(|err| io_at(&profiles, err))?;
    }
    let local_installer = instance_dir.join(format!(".wm-{}-installer.jar", loader.as_str()));
    tokio::fs::copy(&installer_path, &local_installer)
        .await
        .map_err(|err| io_at(&local_installer, err))?;
    let _remove = RemoveOnDrop(local_installer.clone());
    let java = match installer_runtime(http, paths, &vanilla, game_version).await {
        Ok(runtime) => runtime,
        Err(err) => {
            if created_profiles {
                let _ = tokio::fs::remove_file(&profiles).await;
            }
            return Err(err);
        }
    };
    let started = Instant::now();
    let run = tokio::time::timeout(
        INSTALL_TIMEOUT,
        tokio::process::Command::new(&java.path)
            .arg("-jar")
            .arg(&local_installer)
            .arg("--installClient")
            .arg(instance_dir)
            .current_dir(instance_dir)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            // A timed-out install must not leave the JVM patching files behind.
            .kill_on_drop(true)
            .output(),
    )
    .await;
    let output = match run {
        Ok(Ok(output)) => output,
        Ok(Err(err)) => {
            return Err(LauncherError::Message(format!(
                "Failed to start {} installer: {err}",
                loader.as_str()
            )))
        }
        Err(_) => {
            // A truncated cached jar can never succeed: force a fresh download.
            let _ = tokio::fs::remove_file(&installer_path).await;
            return Err(LauncherError::Message(format!(
                "{} installer timed out after {} minutes",
                loader.as_str(),
                INSTALL_TIMEOUT.as_secs() / 60
            )));
        }
    };
    if !output.status.success() {
        // The installer logs to `<installer>.log` in its working folder; stderr
        // is often empty, so the log carries the actual reason.
        let log_path = instance_dir.join(format!(
            "{}.log",
            local_installer
                .file_name()
                .map(|name| name.to_string_lossy().into_owned())
                .unwrap_or_default()
        ));
        let mut tail = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let log_tail = file_tail(&log_path, 2500);
        if !log_tail.is_empty() {
            if !tail.is_empty() {
                tail.push('\n');
            }
            tail.push_str(&log_tail);
        }
        if started.elapsed() < Duration::from_secs(15) {
            // A jar that fails at once is damaged: make the next attempt download it again.
            let _ = tokio::fs::remove_file(&installer_path).await;
        }
        return Err(LauncherError::Message(format!(
            "{} installer failed: {}",
            loader.as_str(),
            tail.chars()
                .rev()
                .take(2500)
                .collect::<String>()
                .chars()
                .rev()
                .collect::<String>()
        )));
    }

    // 6) Publish the result into the shared folders.
    let (_, generated) = find_generated_json(instance_dir, loader, expected_id.as_deref())
        .ok_or_else(|| {
            LauncherError::Message(format!(
                "{} installer did not produce a version JSON",
                loader.as_str()
            ))
        })?;
    publish_install(
        &vanilla,
        &generated,
        &json_path,
        instance_dir,
        paths,
        created_profiles,
    )
    .await?;
    Ok(version)
}

async fn publish_install(
    vanilla: &Value,
    generated: &Path,
    json_path: &Path,
    instance_dir: &Path,
    paths: &AppPaths,
    created_profiles: bool,
) -> Result<(), LauncherError> {
    // Libraries first: the merged document is the "installed" marker, so it
    // must only appear once the patched jars are in the shared library folder.
    publish_processed_libraries(instance_dir, paths).await?;
    let child = read_json(generated)?;
    let merged = merge_json_values(vanilla, &child)?;
    save_merged(json_path, &merged)?;
    clear_installer_leftovers(instance_dir, created_profiles);
    Ok(())
}

fn read_json(path: &Path) -> Result<Value, LauncherError> {
    let text = std::fs::read_to_string(path).map_err(|err| io_at(path, err))?;
    serde_json::from_str(&text).map_err(|err| {
        LauncherError::Message(format!("invalid version json {}: {err}", path.display()))
    })
}

/// Vanilla document + the installer's profile (`inheritsFrom` already resolved):
/// libraries and arguments are appended, everything else is taken from the
/// loader profile. A corrupt document is an error, never a panic.
pub(crate) fn merge_json_values(vanilla: &Value, child: &Value) -> Result<Value, LauncherError> {
    if !vanilla.is_object() {
        return Err(LauncherError::CorruptVersion {
            reason: "version json is not an object".into(),
        });
    }
    let mut out = vanilla.clone();
    if let Some(child_obj) = child.as_object() {
        for (key, value) in child_obj {
            // Installers write placeholders such as `"logging": {}`; an empty
            // value must not erase the vanilla setting it sits next to.
            if value.as_object().is_some_and(serde_json::Map::is_empty)
                || value.as_array().is_some_and(Vec::is_empty)
            {
                continue;
            }
            if key == "libraries" {
                let mut libs = out
                    .get("libraries")
                    .and_then(Value::as_array)
                    .cloned()
                    .unwrap_or_default();
                let existing: HashSet<String> = libs
                    .iter()
                    .filter_map(|v| v.get("name").and_then(Value::as_str).map(str::to_string))
                    .collect();
                if let Some(more) = value.as_array() {
                    for lib in more {
                        if let Some(name) = lib.get("name").and_then(Value::as_str) {
                            if !existing.contains(name) {
                                libs.push(lib.clone());
                            }
                        } else {
                            libs.push(lib.clone());
                        }
                    }
                }
                out["libraries"] = Value::Array(libs);
            } else if key == "arguments" {
                if let (Some(base), Some(extra)) = (
                    out.get_mut("arguments").and_then(Value::as_object_mut),
                    value.as_object(),
                ) {
                    for arg_key in ["jvm", "game"] {
                        let Some(extra_list) = extra.get(arg_key).and_then(Value::as_array) else {
                            continue;
                        };
                        let entry = base
                            .entry(arg_key)
                            .or_insert_with(|| Value::Array(Vec::new()));
                        if !entry.is_array() {
                            *entry = Value::Array(Vec::new());
                        }
                        if let Some(list) = entry.as_array_mut() {
                            for item in extra_list {
                                if !list.contains(item) {
                                    list.push(item.clone());
                                }
                            }
                        }
                    }
                } else {
                    out["arguments"] = value.clone();
                }
            } else {
                out[key.as_str()] = value.clone();
            }
        }
    }
    Ok(out)
}

fn save_merged(path: &Path, merged: &Value) -> Result<(), LauncherError> {
    let text = serde_json::to_string_pretty(merged)
        .map_err(|err| LauncherError::Message(format!("serialize version json: {err}")))?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|err| io_at(parent, err))?;
    }
    std::fs::write(path, text).map_err(|err| io_at(path, err))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn vanilla() -> Value {
        serde_json::json!({
            "id": "1.20.1",
            "mainClass": "net.minecraft.client.main.Main",
            "logging": { "client": { "argument": "-Dlog4j.configurationFile=${path}", "file": { "id": "client-1.12.xml" } } },
            "javaVersion": { "majorVersion": 17 },
            "libraries": [{ "name": "com.mojang:brigadier:1.1.8" }],
            "arguments": { "jvm": ["-cp", "${classpath}"], "game": ["--username", "${auth_player_name}"] }
        })
    }

    fn profile() -> Value {
        serde_json::json!({
            "id": "1.20.1-forge-47.4.32",
            "inheritsFrom": "1.20.1",
            "mainClass": "cpw.mods.bootstraplauncher.BootstrapLauncher",
            "logging": {},
            "libraries": [
                { "name": "cpw.mods:bootstraplauncher:1.1.2" },
                { "name": "com.mojang:brigadier:1.1.8" }
            ],
            "arguments": { "jvm": ["-DlibraryDirectory=${library_directory}"], "game": ["--launchTarget", "forgeclient"] }
        })
    }

    #[test]
    fn merge_keeps_vanilla_logging_and_appends_libraries_and_arguments() {
        let merged = merge_json_values(&vanilla(), &profile()).unwrap();
        assert_eq!(
            merged
                .pointer("/logging/client/file/id")
                .and_then(Value::as_str),
            Some("client-1.12.xml")
        );
        assert_eq!(
            merged.pointer("/mainClass").and_then(Value::as_str),
            Some("cpw.mods.bootstraplauncher.BootstrapLauncher")
        );
        assert_eq!(
            merged.pointer("/javaVersion/majorVersion"),
            Some(&Value::from(17))
        );
        let libs = merged["libraries"].as_array().unwrap();
        assert_eq!(libs.len(), 2, "duplicate coordinates are not repeated");
        let jvm = merged["arguments"]["jvm"].as_array().unwrap();
        assert_eq!(jvm.len(), 3);
        assert_eq!(
            jvm[2],
            Value::String("-DlibraryDirectory=${library_directory}".into())
        );
        let game = merged["arguments"]["game"].as_array().unwrap();
        assert_eq!(game.len(), 4);
        assert_eq!(game[2], Value::String("--launchTarget".into()));
        assert_eq!(game[3], Value::String("forgeclient".into()));
    }

    #[test]
    fn merge_rejects_non_object_documents_instead_of_panicking() {
        let bad = Value::String("not json".into());
        assert!(merge_json_values(&bad, &profile()).is_err());
        assert!(merge_json_values(&vanilla(), &Value::Null).is_ok());
    }

    #[test]
    fn merge_tolerates_non_array_argument_groups() {
        let mut base = vanilla();
        base["arguments"]["jvm"] = Value::String("broken".into());
        let merged = merge_json_values(&base, &profile()).unwrap();
        assert_eq!(merged["arguments"]["jvm"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn forge_versions_are_newest_first_and_scoped_to_the_game_version() {
        let text = r#"{"1.20.1":["1.20.1-47.0.0","1.20.1-47.4.32","1.20.1-47.4.100","47.9.0"],"1.21":["1.21-52.0.0"]}"#;
        let versions = parse_forge_versions(text, "1.20.1").unwrap();
        assert_eq!(
            versions,
            vec!["1.20.1-47.4.100", "1.20.1-47.4.32", "1.20.1-47.0.0"]
        );
        assert!(parse_forge_versions(text, "1.19.2").unwrap().is_empty());
        assert!(parse_forge_versions("not json", "1.20.1").is_err());
    }

    #[test]
    fn version_order_does_not_depend_on_the_mirror_order() {
        let mut versions = vec![
            "1.20.1-47.4.4".to_string(),
            "1.20.1-47.4.32".to_string(),
            "1.20.1-47.4.10".to_string(),
            "1.20.1-47.10.0".to_string(),
            "1.20.1-47.4.32".to_string(),
        ];
        sort_versions_newest_first(&mut versions);
        assert_eq!(
            versions,
            vec![
                "1.20.1-47.10.0",
                "1.20.1-47.4.32",
                "1.20.1-47.4.10",
                "1.20.1-47.4.4",
            ]
        );
    }

    #[test]
    fn neoforge_line_is_exact_per_minecraft_version() {
        assert_eq!(neoforge_prefix("1.20.1").as_deref(), Some("20.1."));
        assert_eq!(neoforge_prefix("1.20.4").as_deref(), Some("20.4."));
        assert_eq!(neoforge_prefix("1.21.1").as_deref(), Some("21.1."));
        assert_eq!(neoforge_prefix("1.21").as_deref(), Some("21.0."));
        assert_eq!(neoforge_prefix("26.4.1").as_deref(), Some("26.4.1."));
        assert_eq!(neoforge_prefix("26.1").as_deref(), Some("26.1.0."));
        assert_eq!(neoforge_prefix("24w14potato"), None);
        assert_eq!(neoforge_prefix(""), None);
    }

    #[test]
    fn neoforge_versions_ignore_other_lines_and_pre_releases_sort_last() {
        let text = "<metadata>\n<version>21.1.268</version>\n<version>21.11.48</version>\n<version>21.1.9</version>\n<version>21.1.2-beta</version>\n<version>21.8.57</version>\n</metadata>";
        assert_eq!(
            parse_neoforge_versions(text, "1.21.1"),
            vec!["21.1.268", "21.1.9", "21.1.2-beta"]
        );
        assert!(
            parse_neoforge_versions("<!DOCTYPE foo><version>21.1.268</version>", "1.21.1")
                .is_empty()
        );
        assert_eq!(parse_neoforge_versions(text, "1.21.11"), vec!["21.11.48"]);
    }

    #[test]
    fn generated_ids_match_the_official_installer_layout() {
        assert_eq!(
            expected_generated_id(LoaderKind::Forge, "1.20.1", "1.20.1-47.4.32").as_deref(),
            Some("1.20.1-forge-47.4.32")
        );
        assert_eq!(
            expected_generated_id(LoaderKind::NeoForge, "1.21.1", "21.1.268").as_deref(),
            Some("neoforge-21.1.268")
        );
    }

    #[test]
    fn bare_forge_versions_get_the_maven_prefix() {
        assert_eq!(
            normalize_loader_version(LoaderKind::Forge, "1.20.1", "47.4.32"),
            "1.20.1-47.4.32"
        );
        assert_eq!(
            normalize_loader_version(LoaderKind::Forge, "1.20.1", " 1.20.1-47.4.32 "),
            "1.20.1-47.4.32"
        );
        assert_eq!(
            normalize_loader_version(LoaderKind::NeoForge, "1.21.1", "21.1.268"),
            "21.1.268"
        );
    }

    #[test]
    fn installer_java_falls_back_to_the_legacy_rule() {
        assert_eq!(legacy_java_major("1.16.5"), 8);
        assert_eq!(legacy_java_major("1.20.1"), 17);
        assert_eq!(legacy_java_major("1.20.5"), 21);
        assert_eq!(legacy_java_major("26.1"), 21);
        assert_eq!(vanilla()["javaVersion"]["majorVersion"].as_u64(), Some(17));
    }

    #[test]
    fn processor_intermediates_are_not_published() {
        assert!(is_processor_intermediate(
            "client-1.20.1-20230612.114412-slim.jar"
        ));
        assert!(is_processor_intermediate(
            "client-1.20.1-20230612.114412-extra.jar.cache"
        ));
        assert!(is_processor_intermediate(
            "neoform-1.21.1-20240808.144430-mappings-merged.txt"
        ));
        assert!(!is_processor_intermediate(
            "client-1.20.1-20230612.114412-srg.jar"
        ));
        assert!(!is_processor_intermediate(
            "forge-1.20.1-47.4.32-client.jar"
        ));
    }

    #[test]
    fn processed_libraries_are_copied_once_into_the_shared_folder() {
        let root = std::env::temp_dir().join(format!("wm-loader-{}", uuid::Uuid::new_v4()));
        let instance = root.join("instances/pack");
        let libs = root.join("meta/libraries");
        let srg = PathBuf::from(
            "net/minecraft/client/1.20.1-20230612.114412/client-1.20.1-20230612.114412-srg.jar",
        );
        std::fs::create_dir_all(instance.join("libraries").join(&srg).parent().unwrap()).unwrap();
        std::fs::create_dir_all(instance.join("versions/neoforge-21.1.268")).unwrap();
        std::fs::write(instance.join("libraries").join(&srg), b"srg-jar").unwrap();
        std::fs::write(
            instance.join("libraries/net/minecraft/client/1.20.1-20230612.114412/client-1.20.1-20230612.114412-slim.jar"),
            b"slim",
        )
        .unwrap();
        assert!(installer_leftovers(&instance));
        let paths = AppPaths {
            root: root.clone(),
            instances: root.join("instances"),
            runtime: root.join("runtime"),
            meta: root.join("meta"),
            libraries: libs.clone(),
            assets: root.join("meta/assets"),
            versions: root.join("meta/versions"),
            database: root.join("meta/winmoding.db"),
        };
        let mut copied = 0u64;
        copy_tree_if_changed(&instance.join("libraries"), &paths.libraries, &mut copied).unwrap();
        assert_eq!(copied, 1, "intermediate files are skipped");
        assert_eq!(std::fs::read(libs.join(&srg)).unwrap(), b"srg-jar");
        let mut again = 0u64;
        copy_tree_if_changed(&instance.join("libraries"), &paths.libraries, &mut again).unwrap();
        assert_eq!(again, 0, "unchanged files are not copied twice");
        clear_installer_leftovers(&instance, true);
        assert!(!installer_leftovers(&instance));
        assert!(find_generated_json(&instance, LoaderKind::Forge, None).is_none());
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn generated_document_is_found_by_exact_build_first() {
        let root = std::env::temp_dir().join(format!("wm-loader-{}", uuid::Uuid::new_v4()));
        let instance = root.join("pack");
        for id in ["1.20.1-forge-47.4.30", "1.20.1-forge-47.4.32"] {
            let dir = instance.join("versions").join(id);
            std::fs::create_dir_all(&dir).unwrap();
            std::fs::write(dir.join(format!("{id}.json")), "{}").unwrap();
        }
        let (found, _) = find_generated_json(
            &instance,
            LoaderKind::Forge,
            expected_generated_id(LoaderKind::Forge, "1.20.1", "1.20.1-47.4.32").as_deref(),
        )
        .unwrap();
        assert_eq!(found, "1.20.1-forge-47.4.32");
        remove_stale_generated(
            &instance,
            LoaderKind::Forge,
            expected_generated_id(LoaderKind::Forge, "1.20.1", "1.20.1-47.4.32").as_deref(),
        );
        let names: Vec<String> = std::fs::read_dir(instance.join("versions"))
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        assert_eq!(names, vec!["1.20.1-forge-47.4.32"]);
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn choices_are_cached_until_the_ttl_expires() {
        let cache = choices_cache();
        let before = cache
            .lock()
            .unwrap()
            .get(&(LoaderKind::Forge, "9.9.9".into()))
            .is_none();
        assert!(before);
        cache.lock().unwrap().insert(
            (LoaderKind::Forge, "9.9.9".into()),
            (
                Instant::now(),
                Arc::new(vec![json!({"version": "1.20.1-47.4.32"})]),
            ),
        );
        assert_eq!(cached_choices(LoaderKind::Forge, "9.9.9").unwrap().len(), 1);
        assert!(cached_choices(LoaderKind::NeoForge, "9.9.9").is_none());
        cache
            .lock()
            .unwrap()
            .remove(&(LoaderKind::Forge, "9.9.9".into()));
    }
}
