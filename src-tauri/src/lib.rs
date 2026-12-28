#![allow(dead_code)]
#![allow(clippy::too_many_arguments)]
#![allow(clippy::drop_non_drop)]
#![allow(clippy::type_complexity)]
#![allow(clippy::derivable_impls)]
#![allow(clippy::field_reassign_with_default)]
#![allow(clippy::manual_ok_err)]

mod auth;
mod cache;
mod commands;
mod content;
mod discord;
mod domain;
mod error;
mod facegen;
mod gallery;
mod hashutil;
mod java;
mod launch;
mod logs;
mod native_clients;
mod net;
mod paths;
mod protocol;
mod providers;
mod server_ping;
mod servers;
mod servers_catalog;
mod settings;
mod skins;
mod state;
mod window;

use tauri::Manager;

pub fn run_discord_watch(pid: u32, instance: &str) {
    discord::watch_until_exit(pid, instance);
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let state = state::AppState::open().map_err(|err| err.to_string())?;
            let _ = app
                .asset_protocol_scope()
                .allow_directory(&state.paths.root, true);
            if let Some(local) = dirs::data_local_dir() {
                for name in ["WinModing", "WinLauncher"] {
                    let dir = local.join(name);
                    if dir.is_dir() {
                        let _ = app.asset_protocol_scope().allow_directory(&dir, true);
                    }
                }
            }
            if let Some(window) = app.get_webview_window("main") {
                window::apply_native_material(&window);
                if let Ok(icon) =
                    tauri::image::Image::from_bytes(include_bytes!("../icons/icon-256.png"))
                {
                    let _ = window.set_icon(icon);
                }
            }
            crate::discord::start();
            crate::discord::set_launcher();
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::drag_window,
            commands::wm_window_minimize,
            commands::wm_window_maximize_toggle,
            commands::wm_window_is_maximized,
            commands::wm_window_close,
            commands::wm_instance_size,
            commands::wm_loader_choices,
            commands::wm_list_dir,
            commands::wm_read_text_file,
            commands::wm_write_text_file,
            commands::wm_write_instance_file,
            commands::wm_create_dir,
            commands::wm_rename,
            commands::wm_remove,
            commands::wm_write_binary_file,
            commands::wm_copy_files,
            commands::wm_export_files,
            commands::wm_copy_dir,
            commands::wm_instance_worlds,
            commands::wm_overview,
            commands::wm_set_instance_meta,
            commands::wm_browse,
            commands::wm_read_file_chunk,
            commands::wm_import_world,
            commands::open_external,
            commands::install_launcher_update,
            commands::search_catalog,
            commands::catalog_get_json,
            commands::get_catalog_version,
            commands::save_catalog_download,
            commands::list_saved_catalog,
            commands::open_downloads_folder,
            commands::purge_cache,
            commands::install_modpack,
            commands::install_modpack_file,
            commands::list_pack_export_candidates,
            commands::export_modpack,
            commands::import_default_launcher_path,
            commands::import_list_instances,
            commands::import_instance_from_launcher,
            commands::import_scan,
            commands::import_profile_size,
            commands::import_detect_folder,
            commands::list_instances,
            commands::move_instance,
            commands::create_instance,
            commands::create_instance_and_install,
            commands::list_game_versions,
            commands::instance_full_path,
            commands::instance_is_running,
            commands::instance_running_accounts,
            commands::instance_running_since,
            commands::instance_last_activity,
            commands::show_window,
            commands::is_dev,
            commands::delete_instance,
            commands::duplicate_instance,
            commands::detect_java,
            commands::install_java,
            commands::install_game,
            commands::discord_set_account,
            commands::launch_game,
            commands::stop_game,
            commands::stop_game_launch,
            commands::login_offline,
            commands::login_msa,
            commands::login_ely,
            commands::list_accounts,
            commands::remove_account,
            commands::logs_get_logs,
            commands::logs_get_logs_by_filename,
            commands::logs_get_output_by_filename,
            commands::logs_delete_logs_by_filename,
            commands::logs_delete_logs,
            commands::logs_get_latest_log_cursor,
            commands::should_disable_mouseover,
            commands::save_curseforge_key,
            commands::curseforge_key_set,
            commands::save_microsoft_client_id,
            commands::microsoft_client_id_set,
            commands::resolve_dependencies,
            commands::install_content,
            commands::install_content_from_path,
            commands::add_project_from_version,
            commands::list_installed_content,
            commands::content_is_installed,
            commands::remove_content,
            commands::toggle_disable_content,
            commands::update_instance,
            commands::instance_options,
            commands::save_instance_options,
            commands::get_launcher_settings,
            commands::set_launcher_settings,
            commands::app_directory,
            commands::get_max_memory,
            commands::discord_set_idle,
            commands::pick_path,
            commands::wm_export_text_file,
            commands::wm_import_text_file,
            commands::wm_cloud_get,
            commands::wm_cloud_put,
            commands::millida_mod_status,
            commands::millida_mod_install,
            commands::save_instance_icon_png,
            commands::list_icon_gallery,
            commands::read_image_data_url,
            commands::player_face,
            commands::player_face_remember,
            commands::proxy_media,
            commands::wm_oauth_listen,
            commands::server_status,
            commands::list_recommended_servers,
            commands::list_local_servers,
            commands::save_local_server,
            commands::delete_local_server,
            commands::install_local_server,
            commands::start_local_server,
            commands::stop_local_server,
            commands::local_server_running,
            commands::save_native_client_profile,
            commands::native_client_latest,
            commands::install_native_client,
            commands::launch_native_client,
            commands::native_client_exited,
            commands::native_client_kill,
            commands::list_screenshots,
            commands::delete_screenshot,
            commands::reveal_screenshot,
            commands::list_skins,
            commands::save_skin,
            commands::delete_skin,
            commands::set_skin_slim,
            commands::fetch_skin_url,
            commands::fetch_player_skin,
            commands::save_skin_png,
            commands::ms_skin_profile,
            commands::ms_apply_skin,
            commands::ms_set_cape,
            commands::ms_reset_skin,
            commands::analyze_crash,
            commands::add_play_seconds,
            commands::ignore_mod_update,
            commands::get_catalog_project,
            commands::list_project_versions,
            commands::check_content_updates,
            commands::list_missing_dependencies,
            commands::install_missing_dependencies,
        ])
        .build(tauri::generate_context!());

    match app {
        Ok(app) => {
            app.run(|_handle, event| {
                if let tauri::RunEvent::ExitRequested { .. } = event {
                    crate::discord::spawn_watcher_if_playing();
                }
            });
        }
        Err(err) => {
            eprintln!("WinModing failed to start: {err}");
            std::process::exit(1);
        }
    }
}
