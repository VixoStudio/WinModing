use tauri::{AppHandle, Manager, State};

use crate::error::LauncherError;
use crate::state::AppState;

#[tauri::command]
pub async fn save_curseforge_key(
    state: State<'_, AppState>,
    key: String,
) -> Result<(), LauncherError> {
    state.paths.write_curseforge_key(&key)
}

#[tauri::command]
pub async fn curseforge_key_set(state: State<'_, AppState>) -> Result<bool, LauncherError> {
    Ok(!state.paths.read_curseforge_key().trim().is_empty())
}

#[tauri::command]
pub async fn save_microsoft_client_id(
    state: State<'_, AppState>,
    key: String,
) -> Result<(), LauncherError> {
    state.paths.write_microsoft_client_id(&key)
}

#[tauri::command]
pub async fn microsoft_client_id_set(state: State<'_, AppState>) -> Result<bool, LauncherError> {
    Ok(!state.paths.read_microsoft_client_id().trim().is_empty())
}

#[tauri::command]
pub fn get_launcher_settings(
    state: State<'_, AppState>,
) -> Result<crate::settings::LauncherSettings, LauncherError> {
    Ok(crate::settings::load(&state.paths))
}

#[tauri::command]
pub fn set_launcher_settings(
    state: State<'_, AppState>,
    settings: crate::settings::LauncherSettings,
) -> Result<(), LauncherError> {
    let previous = crate::settings::load(&state.paths);
    crate::settings::save(&state.paths, &settings)?;
    let proxy_changed = previous.network_proxy.as_deref().map(str::trim)
        != settings.network_proxy.as_deref().map(str::trim);
    let dir_changed = previous.custom_dir != settings.custom_dir;
    let discord_id_changed = previous.discord_client_id != settings.discord_client_id;
    let discord_disabled = previous.discord_rpc && !settings.discord_rpc;
    let discord_enabled_now = !previous.discord_rpc && settings.discord_rpc;
    let any_running = state.games.any_running();
    if proxy_changed || dir_changed {
        if let Err(err) = state.http.refresh_proxies() {
            log::warn!("failed to rebuild HTTP pool after settings change: {err}");
        }
    }
    if discord_disabled {
        crate::discord::set_idle();
    } else if discord_enabled_now {
        if any_running {
            crate::discord::reload();
        } else {
            crate::discord::set_launcher();
        }
    } else if discord_id_changed {
        crate::discord::reload();
    }
    Ok(())
}

#[tauri::command]
pub fn get_max_memory() -> u64 {
    crate::java::total_memory_kib()
}

#[tauri::command]
pub fn discord_set_idle() {
    crate::discord::set_idle();
}

#[tauri::command]
pub fn app_directory(state: State<'_, AppState>) -> String {
    state.paths.root.display().to_string()
}

#[tauri::command]
pub async fn show_window(app: AppHandle) -> Result<(), LauncherError> {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
    Ok(())
}

#[tauri::command]
pub fn is_dev() -> bool {
    cfg!(debug_assertions)
}

#[tauri::command]
pub fn should_disable_mouseover() -> bool {
    false
}

#[tauri::command]
pub async fn wm_cloud_get(
    state: State<'_, AppState>,
    url: String,
) -> Result<String, LauncherError> {
    let http = state.http.clone();
    drop(state);
    http.cloud_get_text(&url).await
}

#[tauri::command]
pub async fn wm_cloud_put(
    state: State<'_, AppState>,
    url: String,
    body: String,
) -> Result<bool, LauncherError> {
    let http = state.http.clone();
    drop(state);
    http.cloud_put_text(&url, &body).await?;
    Ok(true)
}

#[tauri::command]
pub async fn pick_path(
    app: AppHandle,
    directory: bool,
    multiple: bool,
    filters: Vec<String>,
) -> Option<serde_json::Value> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    let _ = app.run_on_main_thread(move || {
        let mut dialog = rfd::FileDialog::new();
        if !filters.is_empty() {
            let names: Vec<&str> = filters.iter().map(String::as_str).collect();
            dialog = dialog.add_filter("Files", &names);
        }
        let picked = if directory {
            dialog
                .pick_folder()
                .map(|path| serde_json::Value::String(path.to_string_lossy().into_owned()))
        } else if multiple {
            dialog.pick_files().map(|paths| {
                serde_json::Value::Array(
                    paths
                        .into_iter()
                        .map(|path| serde_json::Value::String(path.to_string_lossy().into_owned()))
                        .collect(),
                )
            })
        } else {
            dialog
                .pick_file()
                .map(|path| serde_json::Value::String(path.to_string_lossy().into_owned()))
        };
        let _ = tx.send(picked);
    });
    rx.await.ok().flatten()
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedTextFile {
    pub path: String,
    pub content: String,
}

/// Shows a native "Save as…" dialog and writes UTF-8 text chosen by the user (settings export).
#[tauri::command]
pub async fn wm_export_text_file(
    app: AppHandle,
    default_name: String,
    filters: Vec<String>,
    content: String,
) -> Result<Option<String>, LauncherError> {
    const MAX_BYTES: usize = 4 * 1024 * 1024;
    if content.len() > MAX_BYTES {
        return Err(LauncherError::Message(
            "Файл настроек слишком большой для экспорта (максимум 4 МБ)".into(),
        ));
    }
    let (tx, rx) = tokio::sync::oneshot::channel();
    let _ = app.run_on_main_thread(move || {
        let mut dialog = rfd::FileDialog::new().set_file_name(default_name.as_str());
        if !filters.is_empty() {
            let names: Vec<&str> = filters.iter().map(String::as_str).collect();
            dialog = dialog.add_filter("WinModing", &names);
        }
        let _ = tx.send(dialog.save_file());
    });
    let Some(path) = rx.await.ok().flatten() else {
        return Ok(None);
    };
    tokio::fs::write(&path, content.as_bytes())
        .await
        .map_err(|err| crate::error::io_at(&path, err))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// Shows a native "Open file…" dialog and returns the selected UTF-8 text file (settings import).
#[tauri::command]
pub async fn wm_import_text_file(
    app: AppHandle,
    filters: Vec<String>,
) -> Result<Option<ImportedTextFile>, LauncherError> {
    const MAX_BYTES: u64 = 4 * 1024 * 1024;
    let (tx, rx) = tokio::sync::oneshot::channel();
    let _ = app.run_on_main_thread(move || {
        let mut dialog = rfd::FileDialog::new();
        if !filters.is_empty() {
            let names: Vec<&str> = filters.iter().map(String::as_str).collect();
            dialog = dialog.add_filter("WinModing", &names);
        }
        let _ = tx.send(dialog.pick_file());
    });
    let Some(path) = rx.await.ok().flatten() else {
        return Ok(None);
    };
    let meta = tokio::fs::metadata(&path)
        .await
        .map_err(|err| crate::error::io_at(&path, err))?;
    if meta.len() > MAX_BYTES {
        return Err(LauncherError::Message(
            "Файл настроек слишком большой (максимум 4 МБ)".into(),
        ));
    }
    let bytes = tokio::fs::read(&path)
        .await
        .map_err(|err| crate::error::io_at(&path, err))?;
    let content = String::from_utf8(bytes).map_err(|_| {
        LauncherError::Message("Файл настроек должен быть в кодировке UTF-8".into())
    })?;
    Ok(Some(ImportedTextFile {
        path: path.to_string_lossy().into_owned(),
        content,
    }))
}
