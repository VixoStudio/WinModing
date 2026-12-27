//! In-game media gallery: screenshots and recorded clips from every instance.
//!
//! Images come from `<instance>/screenshots`; videos come from `screenshots`, `clips`
//! (Replay & Rollback clips) and `recordings`. Video clips may have a sibling JPEG/PNG poster
//! with the same file stem (Replay & Rollback writes one) — it is used as the card preview and
//! skipped as a standalone gallery item.

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::error::{io_at, LauncherError};
use crate::paths::AppPaths;

const MEDIA_FOLDERS: [&str; 3] = ["screenshots", "clips", "recordings"];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotEntry {
    pub instance_id: String,
    pub instance_name: String,
    pub file_name: String,
    pub path: String,
    pub size: u64,
    pub modified: i64,
    /// "image" or "video".
    pub kind: String,
    /// Poster image next to a video clip (same stem), when one exists.
    pub poster_path: Option<String>,
}

fn is_image(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".png")
        || lower.ends_with(".jpg")
        || lower.ends_with(".jpeg")
        || lower.ends_with(".webp")
}

fn is_video(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".mp4")
        || lower.ends_with(".webm")
        || lower.ends_with(".mov")
        || lower.ends_with(".m4v")
        || lower.ends_with(".mkv")
}

fn is_media(name: &str) -> bool {
    is_image(name) || is_video(name)
}

fn modified_secs(meta: &std::fs::Metadata) -> i64 {
    meta.modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or(0)
}

fn poster_for(video: &Path) -> Option<PathBuf> {
    for ext in ["jpg", "jpeg", "png", "webp"] {
        let candidate = video.with_extension(ext);
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

fn stem_key(path: &Path) -> String {
    path.file_stem()
        .and_then(|name| name.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
}

fn scan_folder(
    dir: &Path,
    folder: &str,
    instance_id: &str,
    instance_name: &str,
    out: &mut Vec<ScreenshotEntry>,
) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    let paths: Vec<PathBuf> = entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.is_file())
        .collect();

    // Companion poster images of clips share the stem of a video in the same folder.
    let video_stems: HashSet<String> = paths
        .iter()
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(is_video)
        })
        .map(|path| stem_key(path))
        .collect();

    for path in paths {
        let file_name = path
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_default();
        let video = is_video(&file_name);
        let image = !video && is_image(&file_name);
        if !video && !image {
            continue;
        }
        // In clips/recordings the same-stem JPEG/PNG is the video poster, not a separate item.
        if image && folder != "screenshots" && video_stems.contains(&stem_key(&path)) {
            continue;
        }
        let Ok(meta) = std::fs::metadata(&path) else {
            continue;
        };
        let poster_path = if video {
            poster_for(&path).map(|poster| poster.display().to_string())
        } else {
            None
        };
        out.push(ScreenshotEntry {
            instance_id: instance_id.to_string(),
            instance_name: instance_name.to_string(),
            file_name,
            path: path.display().to_string(),
            size: meta.len(),
            modified: modified_secs(&meta),
            kind: if video {
                "video".to_string()
            } else {
                "image".to_string()
            },
            poster_path,
        });
    }
}

pub fn list_screenshots(paths: &AppPaths, instances: &[(String, String)]) -> Vec<ScreenshotEntry> {
    let mut out = Vec::new();
    for (id, name) in instances {
        let instance_dir = paths.instance_dir(id);
        for folder in MEDIA_FOLDERS {
            scan_folder(&instance_dir.join(folder), folder, id, name, &mut out);
        }
    }
    out.sort_by(|a, b| {
        b.modified
            .cmp(&a.modified)
            .then_with(|| a.file_name.cmp(&b.file_name))
    });
    out
}

/// Canonical path of a gallery file, checked to live inside an instance's media folder.
fn checked_media_path(paths: &AppPaths, target: &str) -> Result<PathBuf, LauncherError> {
    let trimmed = target.trim();
    if trimmed.is_empty() {
        return Err(LauncherError::Message("media path is empty".into()));
    }
    let raw = PathBuf::from(trimmed);
    let canonical = std::fs::canonicalize(&raw).map_err(|err| io_at(&raw, err))?;
    let instances_root =
        std::fs::canonicalize(&paths.instances).map_err(|err| io_at(&paths.instances, err))?;
    if !canonical.starts_with(&instances_root) {
        return Err(LauncherError::Message(
            "media file is outside the instances folder".into(),
        ));
    }
    let parent_is_media = canonical
        .parent()
        .and_then(|parent| parent.file_name())
        .and_then(|name| name.to_str())
        .is_some_and(|name| {
            MEDIA_FOLDERS
                .iter()
                .any(|folder| name.eq_ignore_ascii_case(folder))
        });
    let file_is_media = canonical
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(is_media);
    if !parent_is_media || !file_is_media {
        return Err(LauncherError::Message("not a gallery media file".into()));
    }
    Ok(canonical)
}

pub fn delete_screenshot(paths: &AppPaths, target: &str) -> Result<bool, LauncherError> {
    let canonical = checked_media_path(paths, target)?;
    let parent_name = canonical
        .parent()
        .and_then(|parent| parent.file_name())
        .and_then(|name| name.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let is_video = canonical
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(is_video);
    std::fs::remove_file(&canonical).map_err(|err| io_at(&canonical, err))?;
    // Deleting a clip also removes its companion poster so it does not linger as a screenshot.
    if is_video && parent_name != "screenshots" {
        for ext in ["jpg", "jpeg", "png", "webp"] {
            let poster = canonical.with_extension(ext);
            if poster.is_file() {
                let _ = std::fs::remove_file(poster);
            }
        }
    }
    Ok(true)
}

/// Opens the system file manager with the given gallery file selected (or its folder).
pub fn reveal_screenshot(paths: &AppPaths, target: &str) -> Result<bool, LauncherError> {
    let canonical = checked_media_path(paths, target)?;
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // Explorer does not understand the extended-length `\\?\` prefix canonicalize adds.
        let full = canonical.to_string_lossy();
        let full_ref: &str = &full;
        let select_path = full_ref.strip_prefix(r"\\?\").unwrap_or(full_ref);
        let mut command = std::process::Command::new("explorer");
        command.raw_arg(format!("/select,\"{select_path}\""));
        command.creation_flags(0x0800_0000);
        command
            .spawn()
            .map(|_| ())
            .map_err(|err| io_at(select_path, err))?;
        Ok(true)
    }
    #[cfg(not(windows))]
    {
        let folder = canonical
            .parent()
            .ok_or_else(|| LauncherError::Message("media folder was not found".into()))?;
        std::process::Command::new("xdg-open")
            .arg(folder)
            .spawn()
            .map(|_| ())
            .map_err(|err| io_at(folder, err))?;
        Ok(true)
    }
}
