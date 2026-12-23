//! Modpack installation (.mrpack / CurseForge zip) and .mrpack export.

use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::Arc;

use serde::Deserialize;
use serde_json::Value;
use tauri::{AppHandle, Emitter};

use crate::commands::create_and_install_impl;
use crate::domain::{ContentHash, CreateInstanceRequest, InstanceRecord};
use crate::error::{io_at, LauncherError};
use crate::net::HttpPool;
use crate::protocol::{
    curseforge_cdn_url, curseforge_headers, curseforge_numeric_id, force_https, is_curseforge_id,
    CURSEFORGE_API, CURSEFORGE_ID_PREFIX, MODRINTH_API,
};
use crate::state::AppState;

use super::{
    lookup_curseforge_id, pick_curseforge_file, read_options, resolve_curseforge_file,
    write_options, CfFile, CfFiles,
};

const PACK_DOWNLOAD_CONCURRENCY: usize = 8;

#[derive(Debug, Deserialize)]
struct MrPackIndex {
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    files: Vec<MrPackFile>,
    #[serde(default)]
    dependencies: HashMap<String, String>,
}

#[derive(Debug, Deserialize, Clone)]
struct MrPackFile {
    path: String,
    #[serde(default)]
    hashes: MrPackHashes,
    #[serde(default)]
    env: Option<MrPackEnv>,
    #[serde(default)]
    downloads: Vec<String>,
}

#[derive(Debug, Default, Deserialize, Clone)]
struct MrPackHashes {
    #[serde(default)]
    sha1: Option<String>,
    #[serde(default)]
    sha512: Option<String>,
}

#[derive(Debug, Default, Deserialize, Clone)]
struct MrPackEnv {
    #[serde(default)]
    client: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CfManifest {
    minecraft: CfManifestMinecraft,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    version: Option<String>,
    #[serde(default)]
    files: Vec<CfManifestFile>,
    #[serde(default)]
    overrides: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CfManifestMinecraft {
    version: String,
    #[serde(default)]
    mod_loaders: Vec<CfManifestLoader>,
}

#[derive(Debug, Deserialize, Clone)]
struct CfManifestLoader {
    id: String,
    #[serde(default)]
    primary: bool,
}

#[derive(Debug, Deserialize, Clone)]
struct CfManifestFile {
    #[serde(rename = "projectID")]
    project_id: u64,
    #[serde(rename = "fileID")]
    file_id: u64,
    #[serde(default)]
    required: bool,
}

struct PackPlan {
    name: String,
    game_version: String,
    loader: String,
    loader_version: Option<String>,
    icon_path: Option<String>,
    content: PackContent,
}

enum PackContent {
    Modrinth {
        files: Vec<MrPackFile>,
        overrides_prefixes: Vec<String>,
    },
    CurseForge {
        files: Vec<CfManifestFile>,
        overrides_prefix: String,
    },
}

fn safe_instance_name(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return "Modpack".into();
    }
    trimmed.chars().take(64).collect()
}

fn supported_loader(
    kind: Option<&str>,
    version: Option<&str>,
) -> Result<(String, Option<String>), LauncherError> {
    match kind.map(|value| value.trim().to_ascii_lowercase()) {
        Some(value) if value == "fabric" => Ok(("fabric".into(), version.map(str::to_string))),
        Some(value) if value == "quilt" => Ok(("quilt".into(), version.map(str::to_string))),
        Some(value) if value == "forge" || value == "neoforge" => {
            Ok((value.to_string(), version.map(str::to_string)))
        }
        _ => Ok(("vanilla".into(), None)),
    }
}

fn parse_mrpack_plan(
    index: &MrPackIndex,
    archive_path: &Path,
    hint_name: Option<String>,
    icon_override: Option<String>,
) -> Result<PackPlan, LauncherError> {
    let game_version = index
        .dependencies
        .get("minecraft")
        .map(|value| value.trim())
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            LauncherError::Message("modrinth.index.json has no minecraft dependency".into())
        })?
        .to_string();
    let (loader, loader_version) = if let Some(version) = index.dependencies.get("fabric-loader") {
        supported_loader(Some("fabric"), Some(version))?
    } else if let Some(version) = index.dependencies.get("quilt-loader") {
        supported_loader(Some("quilt"), Some(version))?
    } else if let Some(version) = index.dependencies.get("neoforge") {
        supported_loader(Some("neoforge"), Some(version))?
    } else if let Some(version) = index.dependencies.get("forge") {
        supported_loader(Some("forge"), Some(version))?
    } else {
        supported_loader(None, None)?
    };
    let name = hint_name
        .filter(|value| !value.trim().is_empty())
        .or_else(|| index.name.clone())
        .unwrap_or_else(|| {
            archive_path
                .file_stem()
                .map(|value| value.to_string_lossy().into_owned())
                .unwrap_or_else(|| "Modpack".into())
        });
    let icon_path = icon_override.or_else(|| extract_zip_icon(archive_path, "icon.png"));
    Ok(PackPlan {
        name: safe_instance_name(&name),
        game_version,
        loader,
        loader_version,
        icon_path,
        content: PackContent::Modrinth {
            files: index.files.clone(),
            overrides_prefixes: vec!["overrides/".into(), "client-overrides/".into()],
        },
    })
}

fn parse_curseforge_plan(
    manifest: &CfManifest,
    archive_path: &Path,
    hint_name: Option<String>,
    icon_override: Option<String>,
) -> Result<PackPlan, LauncherError> {
    let game_version = manifest.minecraft.version.trim().to_string();
    if game_version.is_empty() {
        return Err(LauncherError::Message(
            "CurseForge manifest.json has no Minecraft version".into(),
        ));
    }
    let primary = manifest
        .minecraft
        .mod_loaders
        .iter()
        .find(|item| item.primary)
        .or_else(|| manifest.minecraft.mod_loaders.first());
    let (loader, loader_version) = if let Some(entry) = primary {
        let id = entry.id.trim();
        let (kind, version) = id
            .split_once('-')
            .map(|(left, right)| (left, Some(right)))
            .unwrap_or((id, None));
        supported_loader(Some(kind), version)?
    } else {
        supported_loader(None, None)?
    };
    let name = hint_name
        .filter(|value| !value.trim().is_empty())
        .or_else(|| manifest.name.clone())
        .unwrap_or_else(|| {
            archive_path
                .file_stem()
                .map(|value| value.to_string_lossy().into_owned())
                .unwrap_or_else(|| "Modpack".into())
        });
    let icon_path = icon_override.or_else(|| extract_zip_icon(archive_path, "icon.png"));
    let overrides_prefix = manifest
        .overrides
        .clone()
        .unwrap_or_else(|| "overrides".into())
        .trim_matches('/')
        .to_string();
    Ok(PackPlan {
        name: safe_instance_name(&name),
        game_version,
        loader,
        loader_version,
        icon_path,
        content: PackContent::CurseForge {
            files: manifest.files.clone(),
            overrides_prefix: if overrides_prefix.is_empty() {
                "overrides".into()
            } else {
                overrides_prefix
            },
        },
    })
}

fn read_zip_entry_to_string(zip: &mut zip::ZipArchive<File>, wanted: &str) -> Option<String> {
    let index = (0..zip.len()).find(|index| {
        zip.by_index(*index)
            .ok()
            .and_then(|entry| entry.enclosed_name())
            .and_then(|path| path.to_str().map(|name| name.eq_ignore_ascii_case(wanted)))
            .unwrap_or(false)
    })?;
    let mut entry = zip.by_index(index).ok()?;
    let mut text = String::new();
    entry.read_to_string(&mut text).ok()?;
    Some(text)
}

fn extract_zip_icon(archive_path: &Path, wanted: &str) -> Option<String> {
    let file = File::open(archive_path).ok()?;
    let mut zip = zip::ZipArchive::new(file).ok()?;
    let index = (0..zip.len()).find(|index| {
        zip.by_index(*index)
            .ok()
            .and_then(|entry| entry.enclosed_name())
            .and_then(|path| path.to_str().map(|name| name.eq_ignore_ascii_case(wanted)))
            .unwrap_or(false)
    })?;
    let mut entry = zip.by_index(index).ok()?;
    if entry.is_dir() || entry.size() == 0 || entry.size() > 2_000_000 {
        return None;
    }
    let mut bytes = Vec::new();
    entry.read_to_end(&mut bytes).ok()?;
    if !bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        return None;
    }
    let dir = std::env::temp_dir().join(format!("winmoding-pack-icon-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).ok()?;
    let path = dir.join("icon.png");
    std::fs::write(&path, bytes).ok()?;
    Some(path.display().to_string())
}

fn safe_relative_path(raw: &str) -> Option<PathBuf> {
    let path = Path::new(raw.trim());
    if path.as_os_str().is_empty() || path.is_absolute() {
        return None;
    }
    let mut out = PathBuf::new();
    for component in path.components() {
        match component {
            Component::Normal(part) => out.push(part),
            Component::CurDir => {}
            _ => return None,
        }
    }
    if out.as_os_str().is_empty() {
        None
    } else {
        Some(out)
    }
}

fn extract_overrides(
    archive_path: &Path,
    dest_root: &Path,
    prefixes: &[String],
) -> Result<usize, LauncherError> {
    let file = File::open(archive_path).map_err(|err| io_at(archive_path, err))?;
    let mut zip = zip::ZipArchive::new(file).map_err(|err| LauncherError::CorruptVersion {
        reason: format!("modpack archive: {err}"),
    })?;
    let mut copied = 0usize;
    for index in 0..zip.len() {
        let mut entry = zip
            .by_index(index)
            .map_err(|err| LauncherError::CorruptVersion {
                reason: format!("modpack entry: {err}"),
            })?;
        if entry.is_dir() {
            continue;
        }
        let Some(enclosed) = entry.enclosed_name() else {
            continue;
        };
        let relative = enclosed.to_string_lossy().replace('\\', "/");
        let Some(rest) = prefixes
            .iter()
            .find_map(|prefix| relative.strip_prefix(prefix.as_str()))
        else {
            continue;
        };
        let Some(target_rel) = safe_relative_path(rest) else {
            continue;
        };
        let target = dest_root.join(&target_rel);
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent).map_err(|err| io_at(parent, err))?;
        }
        let mut output = File::create(&target).map_err(|err| io_at(&target, err))?;
        std::io::copy(&mut entry, &mut output).map_err(|err| io_at(&target, err))?;
        copied += 1;
    }
    Ok(copied)
}

async fn download_mrpack_file(
    http: &HttpPool,
    root: &Path,
    file: &MrPackFile,
) -> Result<(), LauncherError> {
    if file
        .env
        .as_ref()
        .and_then(|env| env.client.as_deref())
        .is_some_and(|client| client.eq_ignore_ascii_case("unsupported"))
    {
        return Ok(());
    }
    let Some(relative) = safe_relative_path(&file.path) else {
        return Err(LauncherError::Message(format!(
            "unsafe file path in modpack: {}",
            file.path
        )));
    };
    let dest = root.join(&relative);
    if let Some(parent) = dest.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|err| io_at(parent, err))?;
    }
    let sha1 = file
        .hashes
        .sha1
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ContentHash::sha1);
    let sha512 = file
        .hashes
        .sha512
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ContentHash::sha512);
    if file.downloads.is_empty() {
        return Err(LauncherError::Message(format!(
            "modpack file {} has no download URL",
            file.path
        )));
    }
    let mut last = None;
    for url in &file.downloads {
        let result = if let Some(hash) = sha1.as_ref() {
            http.download_verified(url, &dest, hash).await
        } else if let Some(hash) = sha512.as_ref() {
            http.download_verified(url, &dest, hash).await
        } else {
            http.download_to(url, &dest).await
        };
        match result {
            Ok(()) => return Ok(()),
            Err(err) => last = Some(err),
        }
    }
    Err(last.unwrap_or_else(|| {
        LauncherError::Message(format!("could not download modpack file {}", file.path))
    }))
}

async fn populate_modrinth_pack(
    http: &HttpPool,
    root: &Path,
    archive_path: &Path,
    files: &[MrPackFile],
    overrides_prefixes: &[String],
) -> Result<(), LauncherError> {
    let semaphore = Arc::new(tokio::sync::Semaphore::new(PACK_DOWNLOAD_CONCURRENCY));
    let mut tasks = Vec::new();
    for file in files {
        let permit = semaphore.clone();
        let client = http.clone();
        let root = root.to_path_buf();
        let file = file.clone();
        tasks.push(tokio::spawn(async move {
            let _ticket = permit
                .acquire_owned()
                .await
                .map_err(|err| LauncherError::Message(err.to_string()))?;
            download_mrpack_file(&client, &root, &file).await
        }));
    }
    let mut first_error = None;
    for task in tasks {
        match task.await {
            Ok(Ok(())) => {}
            Ok(Err(err)) => {
                if first_error.is_none() {
                    first_error = Some(err);
                }
            }
            Err(err) => {
                if first_error.is_none() {
                    first_error = Some(LauncherError::Message(format!(
                        "modpack download task failed: {err}"
                    )));
                }
            }
        }
    }
    if let Some(err) = first_error {
        return Err(err);
    }
    let archive = archive_path.to_path_buf();
    let dest = root.to_path_buf();
    let prefixes = overrides_prefixes.to_vec();
    tokio::task::spawn_blocking(move || extract_overrides(&archive, &dest, &prefixes))
        .await
        .map_err(|err| LauncherError::Message(err.to_string()))??;
    Ok(())
}

async fn populate_curseforge_pack(
    http: &HttpPool,
    root: &Path,
    archive_path: &Path,
    files: &[CfManifestFile],
    overrides_prefix: &str,
    api_key: &str,
) -> Result<(), LauncherError> {
    let mods_dir = root.join("mods");
    tokio::fs::create_dir_all(&mods_dir)
        .await
        .map_err(|err| io_at(&mods_dir, err))?;
    let semaphore = Arc::new(tokio::sync::Semaphore::new(PACK_DOWNLOAD_CONCURRENCY));
    let mut tasks = Vec::new();
    for entry in files {
        let permit = semaphore.clone();
        let client = http.clone();
        let mods_dir = mods_dir.clone();
        let file = entry.clone();
        let key = api_key.to_string();
        tasks.push(tokio::spawn(async move {
            let _ticket = permit
                .acquire_owned()
                .await
                .map_err(|err| LauncherError::Message(err.to_string()))?;
            let resolved = resolve_curseforge_file(
                &client,
                &file.project_id.to_string(),
                Some(&file.file_id.to_string()),
                &key,
            )
            .await?;
            super::download_files(&client, &mods_dir, std::slice::from_ref(&resolved)).await?;
            Ok::<(), LauncherError>(())
        }));
    }
    let mut first_error = None;
    for task in tasks {
        match task.await {
            Ok(Ok(())) => {}
            Ok(Err(err)) => {
                if first_error.is_none() {
                    first_error = Some(err);
                }
            }
            Err(err) => {
                if first_error.is_none() {
                    first_error = Some(LauncherError::Message(format!(
                        "CurseForge modpack download task failed: {err}"
                    )));
                }
            }
        }
    }
    if let Some(err) = first_error {
        return Err(err);
    }
    let prefix = format!("{overrides_prefix}/");
    let archive = archive_path.to_path_buf();
    let dest = root.to_path_buf();
    tokio::task::spawn_blocking(move || extract_overrides(&archive, &dest, &[prefix]))
        .await
        .map_err(|err| LauncherError::Message(err.to_string()))??;
    Ok(())
}

fn cleanup_instance(state: &AppState, record: &InstanceRecord) {
    let dir = state.paths.instance_dir(&record.id);
    let _ = std::fs::remove_dir_all(&dir);
    let cache = state.cache.clone();
    let id = record.id.clone();
    tokio::spawn(async move {
        let _ = cache.delete_instance(&id).await;
    });
}

async fn install_archive(
    app: AppHandle,
    state: &AppState,
    archive_path: &Path,
    hint_name: Option<String>,
    icon_override: Option<String>,
    linked: Option<(&str, String, Option<String>)>,
    api_key: &str,
) -> Result<InstanceRecord, LauncherError> {
    let file = File::open(archive_path).map_err(|err| io_at(archive_path, err))?;
    let mut zip = zip::ZipArchive::new(file).map_err(|err| LauncherError::CorruptVersion {
        reason: format!("modpack archive: {err}"),
    })?;
    let plan = if let Some(text) = read_zip_entry_to_string(&mut zip, "modrinth.index.json") {
        let index: MrPackIndex =
            serde_json::from_str(&text).map_err(|err| LauncherError::CorruptVersion {
                reason: format!("modrinth.index.json: {err}"),
            })?;
        parse_mrpack_plan(&index, archive_path, hint_name, icon_override)?
    } else if let Some(text) = read_zip_entry_to_string(&mut zip, "manifest.json") {
        let manifest: CfManifest =
            serde_json::from_str(&text).map_err(|err| LauncherError::CorruptVersion {
                reason: format!("CurseForge manifest.json: {err}"),
            })?;
        parse_curseforge_plan(&manifest, archive_path, hint_name, icon_override)?
    } else {
        return Err(LauncherError::Message(
            "unsupported modpack archive: expected modrinth.index.json (.mrpack) or CurseForge manifest.json".into(),
        ));
    };
    drop(zip);

    let request = CreateInstanceRequest {
        name: plan.name.clone(),
        game_version: plan.game_version.clone(),
        loader: plan.loader.clone(),
        loader_version: plan.loader_version.clone(),
        java_major: None,
        skip_install: false,
        auto_optimize: false,
        icon_path: plan.icon_path.clone(),
    };
    let record = create_and_install_impl(app.clone(), state, request).await?;
    let root = state.paths.instance_dir(&record.id);
    let http = state.http.clone();
    let populated = match &plan.content {
        PackContent::Modrinth {
            files,
            overrides_prefixes,
        } => {
            populate_modrinth_pack(&http, &root, archive_path, files, overrides_prefixes).await
        }
        PackContent::CurseForge {
            files,
            overrides_prefix,
        } => {
            populate_curseforge_pack(
                &http,
                &root,
                archive_path,
                files,
                overrides_prefix,
                api_key,
            )
            .await
        }
    };
    if let Err(err) = populated {
        cleanup_instance(state, &record);
        return Err(err);
    }
    if let Some((source, project_id, version_id)) = linked {
        let mut options = read_options(&root);
        if let Some(map) = options.as_object_mut() {
            map.insert(
                "linkedData".into(),
                serde_json::json!({
                    "source": source,
                    "project_id": project_id,
                    "version_id": version_id,
                    "locked": false,
                }),
            );
        }
        let _ = write_options(&root, &options);
    }
    let _ = app.emit(
        "profile",
        serde_json::json!({
            "uuid": record.id,
            "name": record.name,
            "profile_path": record.id,
            "path": record.id,
            "event": "Edited",
        }),
    );
    if let Some(icon) = plan.icon_path.as_deref() {
        if let Some(parent) = Path::new(icon).parent() {
            if parent
                .file_name()
                .and_then(|value| value.to_str())
                .is_some_and(|value| value.starts_with("winmoding-pack-icon-"))
            {
                let _ = std::fs::remove_dir_all(parent);
            }
        }
    }
    Ok(record)
}

fn pick_mrpack_file(version: &Value) -> Option<(String, String, Option<String>)> {
    let files = version.get("files")?.as_array()?;
    let chosen = files
        .iter()
        .find(|file| {
            file.get("filename")
                .and_then(|value| value.as_str())
                .is_some_and(|name| name.to_ascii_lowercase().ends_with(".mrpack"))
                && file.get("primary").and_then(|value| value.as_bool()) == Some(true)
        })
        .or_else(|| {
            files.iter().find(|file| {
                file.get("filename")
                    .and_then(|value| value.as_str())
                    .is_some_and(|name| name.to_ascii_lowercase().ends_with(".mrpack"))
            })
        })
        .or_else(|| files.iter().find(|file| file.get("primary").and_then(|value| value.as_bool()) == Some(true)))
        .or_else(|| files.first())?;
    let filename = chosen.get("filename")?.as_str()?.to_string();
    let url = chosen.get("url")?.as_str()?.to_string();
    let sha1 = chosen
        .pointer("/hashes/sha1")
        .and_then(|value| value.as_str())
        .map(str::to_string);
    Some((filename, url, sha1))
}

pub(crate) async fn install_modpack_catalog(
    app: AppHandle,
    state: &AppState,
    project_id: &str,
    version_id: Option<&str>,
    source: &str,
) -> Result<InstanceRecord, LauncherError> {
    let http = state.http.clone();
    let api_key = state.paths.read_curseforge_key();
    let project_id = project_id.trim();
    if project_id.is_empty() {
        return Err(LauncherError::Message("modpack id is empty".into()));
    }
    let source_lower = source.trim().to_ascii_lowercase();
    let curseforge = source_lower.contains("curse") || is_curseforge_id(project_id);
    let cache_dir = state
        .paths
        .root
        .join("pack-cache")
        .join(uuid::Uuid::new_v4().to_string());
    tokio::fs::create_dir_all(&cache_dir)
        .await
        .map_err(|err| io_at(&cache_dir, err))?;

    let result = if curseforge {
        let numeric = if is_curseforge_id(project_id) {
            curseforge_numeric_id(project_id).to_string()
        } else {
            lookup_curseforge_id(&http, project_id, &api_key).await?
        };
        let mod_value: Value = http
            .get_json(
                &format!("{CURSEFORGE_API}/mods/{numeric}"),
                &curseforge_headers(&api_key),
            )
            .await
            .unwrap_or(Value::Null);
        let data = mod_value.get("data").cloned().unwrap_or(mod_value);
        let title = data
            .get("name")
            .and_then(|value| value.as_str())
            .map(str::to_string);
        let icon = data
            .pointer("/logo/thumbnailUrl")
            .or_else(|| data.pointer("/logo/url"))
            .and_then(|value| value.as_str())
            .map(force_https);
        let file: CfFile = if let Some(file_id) = version_id
            .map(curseforge_numeric_id)
            .filter(|value| !value.is_empty() && value.chars().all(|ch| ch.is_ascii_digit()))
        {
            let parsed: super::CfFileWrap = http
                .get_json(
                    &format!("{CURSEFORGE_API}/mods/{numeric}/files/{file_id}"),
                    &curseforge_headers(&api_key),
                )
                .await?;
            parsed.data
        } else {
            let parsed: CfFiles = http
                .get_json(
                    &format!("{CURSEFORGE_API}/mods/{numeric}/files?pageSize=50"),
                    &curseforge_headers(&api_key),
                )
                .await?;
            let mut candidates = parsed.data;
            candidates.sort_by(|left, right| right.file_date.cmp(&left.file_date));
            candidates
                .iter()
                .find(|item| item.file_name.to_ascii_lowercase().ends_with(".zip"))
                .cloned()
                .or_else(|| pick_curseforge_file(candidates, "", ""))
                .ok_or_else(|| {
                    LauncherError::Message(format!("no CurseForge modpack file for {numeric}"))
                })?
        };
        let file_name = super::safe_file_name(&file.file_name);
        let archive = cache_dir.join(&file_name);
        let url = file
            .download_url
            .clone()
            .map(|value| force_https(value.trim()))
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| curseforge_cdn_url(file.id, &file.file_name));
        let sha1 = file
            .hashes
            .iter()
            .find(|hash| hash.algo == 1)
            .map(|hash| hash.value.clone());
        if let Some(sha1) = sha1.filter(|value| !value.trim().is_empty()) {
            http.download_verified(&url, &archive, &ContentHash::sha1(sha1))
                .await?;
        } else {
            http.download_to(&url, &archive).await?;
        }
        let linked_project = format!("{CURSEFORGE_ID_PREFIX}{numeric}");
        let actual_version = version_id
            .map(str::to_string)
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| file.id.to_string());
        install_archive(
            app.clone(),
            state,
            &archive,
            title,
            icon,
            Some(("curseforge", linked_project, Some(actual_version))),
            &api_key,
        )
        .await
    } else {
        let project_value: Value = http
            .get_json(
                &format!("{MODRINTH_API}/project/{}", urlencoding::encode(project_id)),
                &[],
            )
            .await
            .unwrap_or(Value::Null);
        let actual_project_id = project_value
            .get("id")
            .and_then(|value| value.as_str())
            .unwrap_or(project_id)
            .to_string();
        let title = project_value
            .get("title")
            .and_then(|value| value.as_str())
            .map(str::to_string);
        let icon = match project_value
            .get("icon_url")
            .and_then(|value| value.as_str())
            .filter(|value| !value.trim().is_empty())
        {
            Some(value) => Some(value.to_string()),
            None => super::fetch_modrinth_icon(&http, &actual_project_id).await,
        };
        let version_value: Value = if let Some(id) = version_id.filter(|value| !value.trim().is_empty()) {
            http.get_json(
                &format!("{MODRINTH_API}/version/{}", urlencoding::encode(id.trim())),
                &[],
            )
            .await?
        } else {
            let list: Vec<Value> = http
                .get_json(
                    &format!(
                        "{MODRINTH_API}/project/{}/version",
                        urlencoding::encode(&actual_project_id)
                    ),
                    &[],
                )
                .await?;
            list.into_iter()
                .find(|row| pick_mrpack_file(row).is_some())
                .ok_or_else(|| {
                    LauncherError::Message(format!(
                        "no modpack version with .mrpack for {actual_project_id}"
                    ))
                })?
        };
        let (file_name, url, sha1) = pick_mrpack_file(&version_value).ok_or_else(|| {
            LauncherError::Message(format!("modpack version has no .mrpack file for {actual_project_id}"))
        })?;
        let actual_version = version_value
            .get("id")
            .and_then(|value| value.as_str())
            .map(str::to_string);
        let archive = cache_dir.join(super::safe_file_name(&file_name));
        if let Some(sha1) = sha1.filter(|value| !value.trim().is_empty()) {
            http.download_verified(&url, &archive, &ContentHash::sha1(sha1))
                .await?;
        } else {
            http.download_to(&url, &archive).await?;
        }
        install_archive(
            app.clone(),
            state,
            &archive,
            title,
            icon,
            Some(("modrinth", actual_project_id, actual_version)),
            &api_key,
        )
        .await
    };
    let _ = tokio::fs::remove_dir_all(&cache_dir).await;
    result
}

fn should_skip_export_dir(name: &str) -> bool {
    matches!(
        name.to_ascii_lowercase().as_str(),
        "logs"
            | "crash-reports"
            | "screenshots"
            | "saves"
            | "natives"
            | "versions"
            | "pack-cache"
            | ".fabric"
            | ".quilt"
            | ".git"
    )
}

fn collect_export_files(root: &Path, dir: &Path, out: &mut Vec<String>, limit: usize) {
    if out.len() >= limit {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    let mut paths: Vec<PathBuf> = entries.flatten().map(|entry| entry.path()).collect();
    paths.sort();
    for path in paths {
        if out.len() >= limit {
            return;
        }
        let name = path
            .file_name()
            .map(|value| value.to_string_lossy().into_owned())
            .unwrap_or_default();
        if path.is_dir() {
            if !should_skip_export_dir(&name) {
                collect_export_files(root, &path, out, limit);
            }
            continue;
        }
        let lower = name.to_ascii_lowercase();
        if lower.ends_with(".disabled")
            || lower.ends_with(".log")
            || lower.ends_with(".db")
            || lower.ends_with(".db-wal")
            || lower.ends_with(".db-shm")
            || lower == "winmoding-last-launch.txt"
            || lower == "icon.png"
            || name == ".DS_Store"
        {
            continue;
        }
        if let Ok(relative) = path.strip_prefix(root) {
            let display = relative
                .components()
                .filter_map(|component| match component {
                    Component::Normal(part) => Some(part.to_string_lossy().into_owned()),
                    _ => None,
                })
                .collect::<Vec<_>>()
                .join("/");
            if !display.is_empty() {
                out.push(display);
            }
        }
    }
}

pub(crate) fn list_pack_export_candidates(
    paths: &crate::paths::AppPaths,
    instance_id: &str,
) -> Result<Vec<String>, LauncherError> {
    if !crate::domain::instance_id_is_safe(instance_id) {
        return Err(LauncherError::Instance {
            id: instance_id.to_string(),
            reason: "unsafe instance id".into(),
        });
    }
    let root = paths.instance_dir(instance_id);
    if !root.is_dir() {
        return Err(LauncherError::Instance {
            id: instance_id.to_string(),
            reason: "not found".into(),
        });
    }
    let mut out = Vec::new();
    collect_export_files(&root, &root, &mut out, 5000);
    Ok(out)
}

pub(crate) fn export_profile_mrpack(
    paths: &crate::paths::AppPaths,
    instance: &InstanceRecord,
    output_path: &str,
    files: &[String],
    version: &str,
    description: &str,
    name: &str,
) -> Result<String, LauncherError> {
    if !crate::domain::instance_id_is_safe(&instance.id) {
        return Err(LauncherError::Instance {
            id: instance.id.clone(),
            reason: "unsafe instance id".into(),
        });
    }
    let trimmed = output_path.trim();
    if trimmed.is_empty() {
        return Err(LauncherError::Message("output path is empty".into()));
    }
    let output = if trimmed.to_ascii_lowercase().ends_with(".mrpack") {
        PathBuf::from(trimmed)
    } else {
        PathBuf::from(format!("{trimmed}.mrpack"))
    };
    if let Some(parent) = output.parent() {
        std::fs::create_dir_all(parent).map_err(|err| io_at(parent, err))?;
    }
    let root = paths.instance_dir(&instance.id);
    let mut dependencies = serde_json::Map::new();
    dependencies.insert(
        "minecraft".into(),
        serde_json::Value::String(instance.game_version.clone()),
    );
    let loader = instance.loader.as_str();
    if matches!(loader, "fabric" | "quilt") {
        if let Some(loader_version) = instance.loader_version.as_deref() {
            if !loader_version.trim().is_empty() {
                dependencies.insert(
                    format!("{loader}-loader"),
                    serde_json::Value::String(loader_version.to_string()),
                );
            }
        }
    }
    let version_id = if version.trim().is_empty() {
        "1.0.0"
    } else {
        version.trim()
    };
    let summary = description.trim();
    let index = serde_json::json!({
        "formatVersion": 1,
        "game": "minecraft",
        "versionId": version_id,
        "name": if name.trim().is_empty() { instance.name.as_str() } else { name.trim() },
        "summary": summary,
        "files": [],
        "dependencies": dependencies,
    });
    let file = File::create(&output).map_err(|err| io_at(&output, err))?;
    let mut writer = zip::ZipWriter::new(file);
    let options = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);
    let index_body = serde_json::to_vec_pretty(&index)
        .map_err(|err| LauncherError::Message(err.to_string()))?;
    writer
        .start_file("modrinth.index.json", options)
        .map_err(|err| LauncherError::Message(format!("mrpack index: {err}")))?;
    writer
        .write_all(&index_body)
        .map_err(|err| io_at(&output, err))?;
    let mut written = 0usize;
    for selected in files {
        let Some(relative) = safe_relative_path(selected) else {
            continue;
        };
        let source = root.join(&relative);
        if !source.is_file() {
            continue;
        }
        let display = relative
            .components()
            .filter_map(|component| match component {
                Component::Normal(part) => Some(part.to_string_lossy().into_owned()),
                _ => None,
            })
            .collect::<Vec<_>>()
            .join("/");
        if display.is_empty() {
            continue;
        }
        let mut input = File::open(&source).map_err(|err| io_at(&source, err))?;
        let entry_name = format!("overrides/{display}");
        writer
            .start_file(entry_name, options)
            .map_err(|err| LauncherError::Message(format!("mrpack entry: {err}")))?;
        std::io::copy(&mut input, &mut writer).map_err(|err| io_at(&output, err))?;
        written += 1;
    }
    let _ = written;
    writer
        .finish()
        .map_err(|err| LauncherError::Message(format!("mrpack finish: {err}")))?;
    Ok(output.display().to_string())
}

pub(crate) async fn install_modpack_file(
    app: AppHandle,
    state: &AppState,
    file_path: &str,
) -> Result<InstanceRecord, LauncherError> {
    let archive = PathBuf::from(file_path.trim());
    if !archive.is_file() {
        return Err(LauncherError::Message(format!(
            "modpack file not found: {}",
            archive.display()
        )));
    }
    let lower = archive
        .file_name()
        .map(|value| value.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    if !(lower.ends_with(".mrpack") || lower.ends_with(".zip")) {
        return Err(LauncherError::Message(
            "modpack must be a .mrpack or CurseForge .zip archive".into(),
        ));
    }
    let api_key = state.paths.read_curseforge_key();
    install_archive(
        app,
        state,
        &archive,
        None,
        None,
        None,
        &api_key,
    )
    .await
}
