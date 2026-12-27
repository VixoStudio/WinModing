use tauri::State;

use crate::error::LauncherError;
use crate::gallery::{self, ScreenshotEntry};
use crate::state::AppState;

#[tauri::command]
pub async fn list_screenshots(
    state: State<'_, AppState>,
) -> Result<Vec<ScreenshotEntry>, LauncherError> {
    let cache = state.cache.clone();
    let paths = state.paths.clone();
    drop(state);
    let records = cache.list_instances().await.unwrap_or_default();
    let instances: Vec<(String, String)> = records
        .into_iter()
        .map(|record| (record.id, record.name))
        .collect();
    Ok(gallery::list_screenshots(&paths, &instances))
}

#[tauri::command]
pub async fn delete_screenshot(
    state: State<'_, AppState>,
    path: String,
) -> Result<bool, LauncherError> {
    let paths = state.paths.clone();
    drop(state);
    tokio::task::spawn_blocking(move || gallery::delete_screenshot(&paths, &path))
        .await
        .map_err(|err| LauncherError::Message(err.to_string()))?
}

#[tauri::command]
pub async fn reveal_screenshot(
    state: State<'_, AppState>,
    path: String,
) -> Result<bool, LauncherError> {
    let paths = state.paths.clone();
    drop(state);
    tokio::task::spawn_blocking(move || gallery::reveal_screenshot(&paths, &path))
        .await
        .map_err(|err| LauncherError::Message(err.to_string()))?
}
