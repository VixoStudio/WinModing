//! In-game screenshots gallery (reads `<instance>/screenshots` folders).

use std::path::PathBuf;

use serde::Serialize;

use crate::error::{io_at, LauncherError};
use crate::paths::AppPaths;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotEntry {
    pub instance_id: String,
    pub instance_name: String,
    pub file_name: String,
    pub path: String,
    pub size: u64,
    pub modified: i64,
}

fn is_image(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".png")
        || lower.ends_with(".jpg")
        || lower.ends_with(".jpeg")
        || lower.ends_with(".webp")
}

pub fn list_screenshots(paths: &AppPaths, instances: &[(String, String)]) -> Vec<ScreenshotEntry> {
    let mut out = Vec::new();
    for (id, name) in instances {
        let dir = paths.instance_dir(id).join("screenshots");
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let file_name = entry.file_name().to_string_lossy().into_owned();
            if !is_image(&file_name) {
                continue;
            }
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            let modified = meta
                .modified()
                .ok()
                .and_then(|time| {
                    time.duration_since(std::time::UNIX_EPOCH)
                        .ok()
                        .map(|duration| duration.as_secs() as i64)
                })
                .unwrap_or(0);
            out.push(ScreenshotEntry {
                instance_id: id.clone(),
                instance_name: name.clone(),
                file_name,
                path: path.display().to_string(),
                size: meta.len(),
                modified,
            });
        }
    }
    out.sort_by(|a, b| {
        b.modified
            .cmp(&a.modified)
            .then_with(|| a.file_name.cmp(&b.file_name))
    });
    out
}

pub fn delete_screenshot(paths: &AppPaths, target: &str) -> Result<bool, LauncherError> {
    let trimmed = target.trim();
    if trimmed.is_empty() {
        return Err(LauncherError::Message("screenshot path is empty".into()));
    }
    let raw = PathBuf::from(trimmed);
    let canonical = std::fs::canonicalize(&raw).map_err(|err| io_at(&raw, err))?;
    let instances_root =
        std::fs::canonicalize(&paths.instances).map_err(|err| io_at(&paths.instances, err))?;
    if !canonical.starts_with(&instances_root) {
        return Err(LauncherError::Message(
            "screenshot is outside the instances folder".into(),
        ));
    }
    let parent_is_screenshots = canonical
        .parent()
        .and_then(|parent| parent.file_name())
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.eq_ignore_ascii_case("screenshots"));
    let file_is_image = canonical
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(is_image);
    if !parent_is_screenshots || !file_is_image {
        return Err(LauncherError::Message("not a screenshot file".into()));
    }
    std::fs::remove_file(&canonical).map_err(|err| io_at(&canonical, err))?;
    Ok(true)
}
