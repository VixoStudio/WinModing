use std::path::PathBuf;

use serde::Deserialize;
use serde::Serialize;

use crate::domain::ContentHash;
use crate::error::LauncherError;
use crate::hashutil::verify_files_parallel;
use crate::launch::args::{
    is_native_coordinate, maven_relative_path, native_matches_arch, parse_version_document,
    rules_allow, AssetIndexFile, HostEnv, LibraryArtifact, VersionDocument,
};
use crate::net::{DownloadJob, HttpPool};
use crate::paths::AppPaths;
use crate::protocol::{asset_object_url, MINECRAFT_LIBRARIES};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallProgress {
    pub stage: String,
    pub completed: u32,
    pub total: u32,
    pub file: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallReport {
    pub version_id: String,
    pub files: u32,
    pub java_major: u32,
}

#[derive(Debug, Deserialize)]
struct Manifest {
    versions: Vec<ManifestEntry>,
}

#[derive(Debug, Deserialize)]
struct ManifestEntry {
    id: String,
    #[serde(rename = "type")]
    version_type: String,
    url: String,
}

pub async fn install_vanilla(
    http: &HttpPool,
    paths: &AppPaths,
    version_id: &str,
    mut progress: impl FnMut(InstallProgress),
) -> Result<InstallReport, LauncherError> {
    progress(stage("manifest", 0, 1, version_id));
    // Try mirrors for version manifest
    let mut manifest_text = None;
    let mut last_err = None;
    for mirror in crate::protocol::VERSION_MANIFEST_MIRRORS {
        match http.get_text(mirror, &[]).await {
            Ok(text) => {
                manifest_text = Some(text);
                break;
            }
            Err(err) => {
                log::warn!("Version manifest mirror {} failed: {}", mirror, err);
                last_err = Some(err);
            }
        }
    }
    let manifest_text = manifest_text.ok_or_else(|| {
        last_err
            .unwrap_or_else(|| LauncherError::Message("All version manifest mirrors failed".into()))
    })?;
    let manifest: Manifest =
        serde_json::from_str(&manifest_text).map_err(|err| LauncherError::CorruptVersion {
            reason: format!("version manifest: {err}"),
        })?;
    let entry = manifest
        .versions
        .into_iter()
        .find(|item| item.id == version_id)
        .ok_or_else(|| LauncherError::CorruptVersion {
            reason: format!("version {version_id} is not in the manifest"),
        })?;
    let json_text = match http.get_text(&entry.url, &[]).await {
        Ok(text) => text,
        Err(primary_err) => {
            // RF-friendly fallback: BMCLAPI serves the same version document by version id.
            let fallback = format!(
                "https://bmclapi2.bangbang93.com/version/{}/json",
                urlencoding::encode(version_id)
            );
            match http.get_text(&fallback, &[]).await {
                Ok(text) => text,
                Err(_) => return Err(primary_err),
            }
        }
    };
    let document = parse_version_document(&json_text)?;
    let version_dir = paths.versions.join(version_id);
    tokio::fs::create_dir_all(&version_dir)
        .await
        .map_err(|err| crate::error::io_at(&version_dir, err))?;
    let json_path = paths.version_json(version_id);
    tokio::fs::write(&json_path, &json_text)
        .await
        .map_err(|err| crate::error::io_at(&json_path, err))?;

    let host = HostEnv::current();
    let mut jobs = Vec::new();
    if let Some(client) = document.downloads.as_ref().map(|item| &item.client) {
        let hash = required_sha1(&client.sha1, &client.url)?;
        jobs.push(DownloadJob {
            url: client.url.clone(),
            dest: paths.version_jar(version_id),
            hash: Some(hash),
        });
    } else {
        return Err(LauncherError::CorruptVersion {
            reason: "client download is missing".into(),
        });
    }
    jobs.extend(collect_library_jobs(paths, &document, &host, false)?);

    let asset_index =
        document
            .asset_index
            .clone()
            .ok_or_else(|| LauncherError::CorruptVersion {
                reason: "assetIndex is missing".into(),
            })?;
    let index_hash = required_sha1(&asset_index.sha1, &asset_index.url)?;
    let index_path = paths
        .assets
        .join("indexes")
        .join(format!("{}.json", asset_index.id));
    jobs.push(DownloadJob {
        url: asset_index.url.clone(),
        dest: index_path.clone(),
        hash: Some(index_hash),
    });
    if let Some(file) = document
        .logging
        .as_ref()
        .and_then(|logging| logging.client.as_ref())
        .and_then(|client| client.file.as_ref())
    {
        let safe_id = safe_log_config_name(&file.id);
        if !file.id.trim().is_empty() && !file.url.trim().is_empty() {
            let dest = paths.assets.join("log_configs").join(&safe_id);
            let hash = file
                .sha1
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(ContentHash::sha1);
            jobs.push(DownloadJob {
                url: file.url.clone(),
                dest,
                hash,
            });
        }
    }

    let parallel = crate::settings::load(paths)
        .max_concurrent_downloads
        .clamp(1, 64) as usize;
    download_with_progress(http, jobs, "libraries", &mut progress, parallel).await?;

    let index_text = tokio::fs::read_to_string(&index_path)
        .await
        .map_err(|err| crate::error::io_at(&index_path, err))?;
    let index: AssetIndexFile =
        serde_json::from_str(&index_text).map_err(|err| LauncherError::CorruptVersion {
            reason: format!("asset index: {err}"),
        })?;
    let mut asset_jobs = Vec::new();
    for (_name, value) in index.objects {
        let hash = value
            .get("hash")
            .and_then(|item| item.as_str())
            .unwrap_or("");
        if hash.len() < 2 {
            continue;
        }
        let Some(url) = asset_object_url(hash) else {
            continue;
        };
        let dest = paths.assets.join("objects").join(&hash[..2]).join(hash);
        asset_jobs.push(DownloadJob {
            url,
            dest,
            hash: Some(ContentHash::sha1(hash)),
        });
    }
    let asset_count = asset_jobs.len() as u32;
    download_with_progress(http, asset_jobs, "assets", &mut progress, parallel).await?;

    let java_major = document
        .java_version
        .as_ref()
        .map(|java| java.major_version)
        .unwrap_or(21);
    let _ = entry.version_type;
    Ok(InstallReport {
        version_id: version_id.to_string(),
        files: asset_count,
        java_major,
    })
}

pub fn collect_library_jobs(
    paths: &AppPaths,
    document: &VersionDocument,
    host: &HostEnv,
    missing_only: bool,
) -> Result<Vec<DownloadJob>, LauncherError> {
    let mut jobs = Vec::new();
    for library in &document.libraries {
        if !rules_allow(&library.rules, host) {
            continue;
        }
        // Native-only jars (x64 / arm64 / x86) share `os.name = windows` rules.
        if is_native_coordinate(&library.name) && !native_matches_arch(&library.name, host.arch) {
            continue;
        }
        if let Some(artifact) = &library.downloads.artifact {
            if let Some(job) = library_job(paths, &library.name, artifact)? {
                if !missing_only || !job.dest.exists() {
                    jobs.push(job);
                }
            }
        } else if let Some(job) = maven_library_job(paths, library)? {
            if !missing_only || !job.dest.exists() {
                jobs.push(job);
            }
        }
        if let Some(classifiers) = &library.downloads.classifiers {
            for key in native_classifier_keys(library, host) {
                let Some(value) = classifiers.get(&key) else {
                    continue;
                };
                if let Ok(artifact) = serde_json::from_value::<LibraryArtifact>(value.clone()) {
                    let coordinate = format!("{}:{key}", library.name);
                    if let Some(job) = library_job(paths, &coordinate, &artifact)? {
                        if !missing_only || !job.dest.exists() {
                            jobs.push(job);
                        }
                    }
                }
                break;
            }
        }
    }
    Ok(jobs)
}

pub async fn ensure_libraries(
    http: &HttpPool,
    paths: &AppPaths,
    document: &VersionDocument,
    host: &HostEnv,
) -> Result<(), LauncherError> {
    let jobs = collect_library_jobs(paths, document, host, true)?;
    if jobs.is_empty() {
        return Ok(());
    }
    let parallel = crate::settings::load(paths)
        .max_concurrent_downloads
        .clamp(1, 64) as usize;
    download_with_progress(http, jobs, "libraries", &mut |_| {}, parallel).await
}

fn library_job(
    paths: &AppPaths,
    coordinate: &str,
    artifact: &LibraryArtifact,
) -> Result<Option<DownloadJob>, LauncherError> {
    let relative = match &artifact.path {
        Some(path) if !path.is_empty() => path.clone(),
        _ => maven_relative_path(coordinate)?,
    };
    let url = if artifact.url.starts_with("http") {
        artifact.url.clone()
    } else if !relative.is_empty() {
        format!("{MINECRAFT_LIBRARIES}/{relative}")
    } else {
        return Ok(None);
    };
    let hash = artifact
        .sha1
        .as_deref()
        .map(str::trim)
        .filter(|item| !item.is_empty())
        .map(ContentHash::sha1);
    Ok(Some(DownloadJob {
        url,
        dest: paths.libraries.join(relative),
        hash,
    }))
}

fn maven_library_job(
    paths: &AppPaths,
    library: &crate::launch::args::LibrarySpec,
) -> Result<Option<DownloadJob>, LauncherError> {
    let base = library
        .url
        .as_deref()
        .map(str::trim)
        .filter(|value| value.starts_with("http"))
        .map(|value| value.trim_end_matches('/').to_string());
    let Some(base) = base else {
        return Ok(None);
    };
    let relative = maven_relative_path(&library.name)?;
    Ok(Some(DownloadJob {
        url: format!("{base}/{relative}"),
        dest: paths.libraries.join(&relative),
        hash: None,
    }))
}

fn required_sha1(value: &Option<String>, url: &str) -> Result<ContentHash, LauncherError> {
    match value
        .as_deref()
        .map(str::trim)
        .filter(|item| !item.is_empty())
    {
        Some(hash) => Ok(ContentHash::sha1(hash)),
        None => Err(LauncherError::MissingHash {
            url: url.to_string(),
        }),
    }
}

async fn download_with_progress(
    http: &HttpPool,
    jobs: Vec<DownloadJob>,
    stage_name: &str,
    progress: &mut impl FnMut(InstallProgress),
    concurrency: usize,
) -> Result<(), LauncherError> {
    let total = jobs.len() as u32;
    progress(stage(stage_name, 0, total, ""));
    let semaphore = std::sync::Arc::new(tokio::sync::Semaphore::new(concurrency.max(1)));
    let mut tasks = Vec::with_capacity(jobs.len());
    for job in jobs {
        let permit = semaphore.clone();
        let client = http.clone();
        let label = job
            .dest
            .file_name()
            .map(|name| name.to_string_lossy().to_string())
            .unwrap_or_default();
        tasks.push(tokio::spawn(async move {
            let _ticket = permit
                .acquire_owned()
                .await
                .map_err(|err| LauncherError::Message(err.to_string()))?;
            if let Some(hash) = &job.hash {
                client.download_verified(&job.url, &job.dest, hash).await?;
            } else {
                log::warn!("no hash for {}; checking HTTPS host and file size", job.url);
                crate::protocol::assert_trusted_https(&job.url)?;
                client.download_to(&job.url, &job.dest).await?;
                let meta = tokio::fs::metadata(&job.dest)
                    .await
                    .map_err(|err| crate::error::io_at(&job.dest, err))?;
                if meta.len() == 0 {
                    return Err(LauncherError::CorruptVersion {
                        reason: format!("empty download from {}", job.url),
                    });
                }
            }
            Ok::<String, LauncherError>(label)
        }));
    }
    let mut completed = 0u32;
    for task in tasks {
        let label = match task.await {
            Ok(result) => result?,
            Err(err) => {
                return Err(LauncherError::Message(format!(
                    "download task failed: {err}"
                )))
            }
        };
        completed += 1;
        if completed % 20 == 0 || completed == total {
            progress(stage(stage_name, completed, total, &label));
        }
    }
    Ok(())
}

/// Keep only a plain file name for the vanilla log4j2 config (`client-1.21.2.xml`).
pub fn safe_log_config_name(id: &str) -> String {
    let cleaned: String = id
        .trim()
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '-' | '_' | '.'))
        .collect();
    if cleaned.is_empty() || cleaned == "." || cleaned == ".." {
        "client-log4j2.xml".into()
    } else {
        cleaned
    }
}

/// Classifier keys for a library's natives jar. Old manifests map the OS name to
/// a classifier (e.g. `windows -> natives-windows-64`) via `library.natives`.
fn native_classifier_keys(
    library: &crate::launch::args::LibrarySpec,
    host: &HostEnv,
) -> Vec<String> {
    let mut keys = Vec::new();
    if let Some(map) = &library.natives {
        if let Some(value) = map.get(host.os_name).and_then(|value| value.as_str()) {
            let arch_bits = if host.arch == "x86" { "32" } else { "64" };
            let resolved = value.replace("${arch}", arch_bits);
            if !resolved.is_empty() {
                keys.push(resolved);
            }
        }
    }
    let legacy = format!("natives-{}", host.os_name);
    if !keys.contains(&legacy) {
        keys.push(legacy);
    }
    keys
}

fn stage(name: &str, completed: u32, total: u32, file: &str) -> InstallProgress {
    InstallProgress {
        stage: name.to_string(),
        completed,
        total,
        file: file.to_string(),
    }
}

pub async fn verify_installed_hashes(
    files: Vec<(PathBuf, ContentHash)>,
) -> Result<(), LauncherError> {
    tokio::task::spawn_blocking(move || verify_files_parallel(&files))
        .await
        .map_err(|err| LauncherError::Message(err.to_string()))?
}

pub fn collect_existing_library_paths(
    paths: &AppPaths,
    document: &VersionDocument,
    host: &HostEnv,
) -> Result<(Vec<PathBuf>, Vec<PathBuf>, Vec<String>), LauncherError> {
    let mut classpath = Vec::new();
    let mut natives = Vec::new();
    let mut missing = Vec::new();
    for library in &document.libraries {
        if !rules_allow(&library.rules, host) {
            continue;
        }
        if is_native_coordinate(&library.name) && !native_matches_arch(&library.name, host.arch) {
            continue;
        }
        let native = is_native_coordinate(&library.name);
        if let Some(artifact) = &library.downloads.artifact {
            let relative = match &artifact.path {
                Some(path) if !path.is_empty() => path.clone(),
                _ => maven_relative_path(&library.name)?,
            };
            let full = paths.libraries.join(&relative);
            if !full.exists() {
                missing.push(relative);
                continue;
            }
            classpath.push(full.clone());
            if native {
                natives.push(full);
            }
        } else if let Ok(relative) = maven_relative_path(&library.name) {
            let full = paths.libraries.join(&relative);
            if !full.exists() {
                missing.push(relative);
            } else {
                classpath.push(full.clone());
                if native {
                    natives.push(full);
                }
            }
        }
        if let Some(classifiers) = &library.downloads.classifiers {
            for key in native_classifier_keys(library, host) {
                let Some(value) = classifiers.get(&key) else {
                    continue;
                };
                if let Ok(artifact) = serde_json::from_value::<LibraryArtifact>(value.clone()) {
                    let coordinate = format!("{}:{key}", library.name);
                    let relative = match &artifact.path {
                        Some(path) if !path.is_empty() => path.clone(),
                        _ => maven_relative_path(&coordinate).unwrap_or_default(),
                    };
                    if relative.is_empty() {
                        continue;
                    }
                    let full = paths.libraries.join(&relative);
                    if full.exists() {
                        classpath.push(full.clone());
                        natives.push(full);
                    } else {
                        missing.push(relative);
                    }
                }
                break;
            }
        }
    }
    Ok((classpath, natives, missing))
}
