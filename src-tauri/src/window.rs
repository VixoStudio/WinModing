use crate::error::{io_at, LauncherError};

#[cfg(windows)]
mod win32 {
    //! Tiny FFI surface for `WM_NCLBUTTONDOWN` window dragging.
    //!
    //! This is safe because `hwnd` is a live Win32 handle from WebView2 on the UI
    //! thread (Tauri sync command). `ReleaseCapture` / `SendMessageW` are the
    //! documented way to start a caption drag; we skip the call when hwnd is null.
    #[link(name = "user32")]
    extern "system" {
        pub fn ReleaseCapture() -> i32;
        pub fn SendMessageW(hwnd: isize, msg: u32, wparam: usize, lparam: isize) -> isize;
    }
}

pub fn apply_native_material(window: &tauri::WebviewWindow) {
    #[cfg(target_os = "windows")]
    {
        if window_vibrancy::apply_mica(window, Some(true)).is_err() {
            let _ = window_vibrancy::apply_acrylic(window, Some((18, 20, 24, 180)));
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = window;
    }
}

/// Must run on the UI thread (sync Tauri command). CSS `-webkit-app-region` is not used:
/// on WebView2 it swallows mouse events without actually moving the window.
pub fn start_os_drag(window: &tauri::WebviewWindow) {
    #[cfg(windows)]
    {
        if let Ok(hwnd) = window.hwnd() {
            let raw = hwnd.0 as isize;
            if raw != 0 {
                // SAFETY: hwnd came from this window on the UI thread and is non-null.
                unsafe {
                    win32::ReleaseCapture();
                    win32::SendMessageW(raw, 0x00A1, 2, 0);
                }
                return;
            }
        }
        let _ = window.start_dragging();
    }
    #[cfg(not(windows))]
    {
        let _ = window.start_dragging();
    }
}

pub fn open_with_os(target: &str) -> Result<(), LauncherError> {
    let target = target.trim();
    if target.is_empty() {
        return Err(LauncherError::Message("empty path".into()));
    }
    #[cfg(windows)]
    {
        let lower = target.to_ascii_lowercase();
        if lower.starts_with("http://")
            || lower.starts_with("https://")
            || lower.starts_with("mailto:")
        {
            // Only these schemes reach the protocol handler. Anything else
            // (`search-ms:`, `ms-settings:`, `ms-msdt:`…) is treated as a file
            // path below and never runs as a registered protocol command.
            let mut command = std::process::Command::new("rundll32");
            command.arg("url.dll,FileProtocolHandler").arg(target);
            return spawn_hidden(command, target);
        }
        if target.contains("://") {
            return Err(LauncherError::Message(format!(
                "unsupported link scheme: {target}"
            )));
        }
        if !std::path::Path::new(target).exists() {
            return Err(LauncherError::Message(format!(
                "path was not found: {target}"
            )));
        }
        let mut command = std::process::Command::new("explorer");
        command.arg(target);
        spawn_hidden(command, target)
    }
    #[cfg(not(windows))]
    {
        std::process::Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map(|_| ())
            .map_err(|err| io_at(target, err))?;
        Ok(())
    }
}

#[cfg(windows)]
fn spawn_hidden(mut command: std::process::Command, target: &str) -> Result<(), LauncherError> {
    use std::os::windows::process::CommandExt;
    command.creation_flags(0x0800_0000);
    command
        .spawn()
        .map(|_| ())
        .map_err(|err| io_at(target, err))
}
