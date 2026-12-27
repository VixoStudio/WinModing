use base64::Engine;
use std::collections::HashMap;
use std::fs::File;
use std::io::Read;
use std::path::Path;
use std::sync::{Mutex, OnceLock};
use std::time::UNIX_EPOCH;

use crate::error::{io_at, LauncherError};

use super::{read_options, write_options};

const DEFAULT_INSTANCE_ICONS: &[&[u8]] = &[
    include_bytes!("../../instance-icons/01.png"),
    include_bytes!("../../instance-icons/02.png"),
    include_bytes!("../../instance-icons/03.png"),
    include_bytes!("../../instance-icons/04.png"),
    include_bytes!("../../instance-icons/05.png"),
    include_bytes!("../../instance-icons/06.png"),
    include_bytes!("../../instance-icons/07.png"),
    include_bytes!("../../instance-icons/08.png"),
];

const MAX_ICON_BYTES: u64 = 8 * 1024 * 1024;

/// Real image type from the file signature, falling back to the extension for
/// unknown data. Keeps mislabelled files (e.g. JPEG bytes saved as icon.png)
/// renderable instead of handing the browser a broken `data:image/png` URL.
pub fn image_mime(bytes: &[u8], path: &Path) -> &'static str {
    if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        "image/png"
    } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        "image/jpeg"
    } else if bytes.starts_with(b"GIF8") {
        "image/gif"
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else {
        match path
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or("png")
            .to_ascii_lowercase()
            .as_str()
        {
            "jpg" | "jpeg" => "image/jpeg",
            "gif" => "image/gif",
            "webp" => "image/webp",
            _ => "image/png",
        }
    }
}

pub fn file_data_url(path: &Path) -> Option<String> {
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() || meta.len() == 0 || meta.len() > MAX_ICON_BYTES {
        return None;
    }
    let bytes = std::fs::read(path).ok()?;
    if bytes.is_empty() {
        return None;
    }
    let mime = image_mime(&bytes, path);
    Some(format!(
        "data:{mime};base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

/// Read a user-picked picture for the icon editors. The UI promises up to 25 MB
/// (and then bakes a 256x256 PNG in the browser), so this path must not share
/// the small 8 MB cap used for already-saved instance icons.
pub fn read_image_file_data_url(path: &Path) -> Option<String> {
    const MAX_PICKED_IMAGE_BYTES: u64 = 32 * 1024 * 1024;
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() || meta.len() == 0 || meta.len() > MAX_PICKED_IMAGE_BYTES {
        return None;
    }
    let bytes = std::fs::read(path).ok()?;
    if bytes.is_empty() {
        return None;
    }
    let mime = image_mime(&bytes, path);
    Some(format!(
        "data:{mime};base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

pub fn attach_icon_data(root: &Path, extra: &mut serde_json::Value) {
    if !extra.is_object() {
        *extra = serde_json::json!({});
    }
    let Some(map) = extra.as_object_mut() else {
        return;
    };
    map.remove("iconDataUrl");
    map.remove("icon_data_url");
    let stored = map
        .get("iconPath")
        .or_else(|| map.get("icon_path"))
        .and_then(|value| value.as_str())
        .map(std::path::PathBuf::from);
    let local = root.join("icon.png");
    let path = if local.is_file() {
        local
    } else if let Some(item) = stored.filter(|item| item.is_file()) {
        if item != local.as_path() {
            if let Some(parent) = local.parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            let _ = std::fs::copy(&item, &local);
        }
        if local.is_file() {
            local
        } else {
            item
        }
    } else {
        return;
    };
    if let Some(url) = file_data_url(&path) {
        map.insert("iconDataUrl".into(), serde_json::Value::String(url));
        map.insert(
            "iconPath".into(),
            serde_json::Value::String(path.display().to_string()),
        );
    }
}

pub fn assign_random_icon(root: &Path) -> Result<String, LauncherError> {
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|value| value.as_nanos() as usize)
        .unwrap_or(0);
    let bytes = DEFAULT_INSTANCE_ICONS[stamp % DEFAULT_INSTANCE_ICONS.len()];
    let dest = root.join("icon.png");
    std::fs::write(&dest, bytes).map_err(|err| io_at(&dest, err))?;
    let mut extra = read_options(root);
    if let Some(map) = extra.as_object_mut() {
        map.insert(
            "iconPath".into(),
            serde_json::Value::String(dest.display().to_string()),
        );
    }
    write_options(root, &extra)?;
    Ok(dest.display().to_string())
}

fn mod_icon_cache() -> &'static Mutex<HashMap<String, (u64, u64, Option<String>)>> {
    static CACHE: OnceLock<Mutex<HashMap<String, (u64, u64, Option<String>)>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn image_data_url(bytes: &[u8], hint: &str) -> Option<String> {
    if bytes.is_empty() || bytes.len() > 1024 * 1024 {
        return None;
    }
    let mime = if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        "image/png"
    } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        "image/jpeg"
    } else if bytes.starts_with(b"GIF8") {
        "image/gif"
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else if hint.to_ascii_lowercase().ends_with(".svg") {
        let head = String::from_utf8_lossy(&bytes[..bytes.len().min(512)]).to_ascii_lowercase();
        if head.contains("<svg") {
            "image/svg+xml"
        } else {
            return None;
        }
    } else {
        return None;
    };
    Some(format!(
        "data:{mime};base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

fn pick_icon_value(value: &serde_json::Value) -> Option<String> {
    match value {
        serde_json::Value::String(text) => {
            let trimmed = text.trim();
            if trimmed.is_empty()
                || trimmed.starts_with("http://")
                || trimmed.starts_with("https://")
                || trimmed.starts_with("data:")
            {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        serde_json::Value::Array(items) => items.iter().find_map(pick_icon_value),
        serde_json::Value::Object(map) => {
            let mut entries: Vec<(&String, &serde_json::Value)> = map.iter().collect();
            entries.sort_by_key(|(key, _)| std::cmp::Reverse(key.parse::<u32>().unwrap_or(0)));
            entries
                .into_iter()
                .find_map(|(_, item)| pick_icon_value(item))
        }
        _ => None,
    }
}

fn json_icon_field(text: &str, pointers: &[&str]) -> Option<String> {
    let value: serde_json::Value = serde_json::from_str(text).ok()?;
    for pointer in pointers {
        let target = if pointer.is_empty() {
            Some(&value)
        } else {
            value.pointer(pointer)
        };
        if let Some(path) = target.and_then(pick_icon_value) {
            return Some(path);
        }
    }
    // Forge 1.12 `mcmod.info`: array of mods (or `{ modList: [...] }`).
    let list = value
        .get("modList")
        .and_then(|item| item.as_array())
        .or_else(|| value.as_array());
    if let Some(items) = list {
        for item in items {
            if let Some(logo) = item
                .get("logoFile")
                .and_then(|item| item.as_str())
                .map(str::trim)
                .filter(|item| {
                    !item.is_empty()
                        && !item.starts_with("http://")
                        && !item.starts_with("https://")
                })
            {
                return Some(logo.to_string());
            }
            if let Some(icon) = item.get("icon").and_then(pick_icon_value) {
                return Some(icon);
            }
        }
    }
    None
}

fn toml_logo_file(text: &str) -> Option<String> {
    for line in text.lines() {
        let trimmed = line.split('#').next().unwrap_or("").trim();
        let Some(rest) = trimmed.strip_prefix("logoFile") else {
            continue;
        };
        let Some(rest) = rest.trim_start().strip_prefix('=') else {
            continue;
        };
        let raw = rest.trim();
        let value = if (raw.starts_with('"') && raw.ends_with('"') && raw.len() >= 2)
            || (raw.starts_with('\'') && raw.ends_with('\'') && raw.len() >= 2)
        {
            &raw[1..raw.len() - 1]
        } else {
            raw
        }
        .trim();
        if !value.is_empty() && !value.starts_with("http://") && !value.starts_with("https://") {
            return Some(value.to_string());
        }
    }
    None
}

fn zip_text(zip: &mut zip::ZipArchive<File>, name: &str) -> Option<String> {
    let mut entry = zip.by_name(name).ok()?;
    if entry.is_dir() || entry.size() == 0 || entry.size() > 2 * 1024 * 1024 {
        return None;
    }
    let mut text = String::new();
    entry.read_to_string(&mut text).ok()?;
    Some(text)
}

fn zip_has(zip: &mut zip::ZipArchive<File>, name: &str) -> bool {
    zip.by_name(name)
        .ok()
        .is_some_and(|entry| !entry.is_dir() && entry.size() > 0 && entry.size() <= 1024 * 1024)
}

fn discover_mod_icon_path(zip: &mut zip::ZipArchive<File>) -> Option<String> {
    if let Some(text) = zip_text(zip, "fabric.mod.json") {
        if let Some(path) = json_icon_field(&text, &["/icon"]) {
            return Some(path);
        }
    }
    if let Some(text) = zip_text(zip, "quilt.mod.json") {
        if let Some(path) = json_icon_field(
            &text,
            &["/quilt_loader/icon", "/icon", "/quilt_loader/metadata/icon"],
        ) {
            return Some(path);
        }
    }
    for toml in ["META-INF/neoforge.mods.toml", "META-INF/mods.toml"] {
        if let Some(text) = zip_text(zip, toml) {
            if let Some(path) = toml_logo_file(&text) {
                return Some(path);
            }
        }
    }
    if let Some(text) = zip_text(zip, "mcmod.info") {
        if let Some(path) = json_icon_field(&text, &[]) {
            return Some(path);
        }
    }
    for fallback in ["pack.png", "icon.png", "logo.png", "modicon.png"] {
        if zip_has(zip, fallback) {
            return Some(fallback.to_string());
        }
    }
    None
}

fn zip_icon_bytes(zip: &mut zip::ZipArchive<File>, icon_path: &str) -> Option<(Vec<u8>, String)> {
    let cleaned = icon_path.trim().trim_start_matches('/').replace('\\', "/");
    if cleaned.is_empty() || cleaned.contains("..") {
        return None;
    }
    if let Ok(mut entry) = zip.by_name(&cleaned) {
        if !entry.is_dir() && entry.size() > 0 && entry.size() <= 1024 * 1024 {
            let mut bytes = Vec::with_capacity(entry.size() as usize);
            entry.read_to_end(&mut bytes).ok()?;
            return Some((bytes, cleaned));
        }
        return None;
    }
    // Some jars differ in letter case between metadata and entry name.
    let lower = cleaned.to_ascii_lowercase();
    let names: Vec<String> = (0..zip.len())
        .filter_map(|index| {
            zip.by_index(index)
                .ok()
                .map(|entry| entry.name().to_string())
        })
        .collect();
    let actual = names
        .into_iter()
        .find(|name| name.to_ascii_lowercase() == lower)?;
    let mut entry = zip.by_name(&actual).ok()?;
    if entry.is_dir() || entry.size() == 0 || entry.size() > 1024 * 1024 {
        return None;
    }
    let mut bytes = Vec::with_capacity(entry.size() as usize);
    entry.read_to_end(&mut bytes).ok()?;
    Some((bytes, actual))
}

fn extract_mod_icon(jar_path: &Path) -> Option<String> {
    let file = File::open(jar_path).ok()?;
    let mut zip = zip::ZipArchive::new(file).ok()?;
    let icon_path = discover_mod_icon_path(&mut zip)?;
    let (bytes, hint) = zip_icon_bytes(&mut zip, &icon_path)?;
    image_data_url(&bytes, &hint)
}

/// Extract a Fabric/Quilt/Forge mod icon from a local jar (cached by mtime/size).
pub fn mod_jar_icon_data_url(jar_path: &Path) -> Option<String> {
    let meta = std::fs::metadata(jar_path).ok()?;
    if !meta.is_file() {
        return None;
    }
    let mtime = meta
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs())
        .unwrap_or(0);
    let size = meta.len();
    let key = jar_path.to_string_lossy().to_string();
    if let Ok(cache) = mod_icon_cache().lock() {
        if let Some((cached_mtime, cached_size, url)) = cache.get(&key) {
            if *cached_mtime == mtime && *cached_size == size {
                return url.clone();
            }
        }
    }
    let result = extract_mod_icon(jar_path).filter(|url| image_data_url_ok(url));
    if let Ok(mut cache) = mod_icon_cache().lock() {
        cache.insert(key, (mtime, size, result.clone()));
    }
    result
}

fn image_data_url_ok(url: &str) -> bool {
    url.starts_with("data:image/") && url.len() <= 2 * 1024 * 1024
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn attach_icon_reads_png_as_data_url() {
        let root = std::env::temp_dir().join(format!("wm-icon-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("icon.png"), DEFAULT_INSTANCE_ICONS[0]).unwrap();
        let mut extra = serde_json::json!({"iconPath": "missing.png"});
        attach_icon_data(&root, &mut extra);
        let url = extra.get("iconDataUrl").and_then(|v| v.as_str()).unwrap();
        assert!(url.starts_with("data:image/png;base64,"));
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn attach_icon_turns_non_object_into_map() {
        let root = std::env::temp_dir().join(format!("wm-icon-null-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("icon.png"), DEFAULT_INSTANCE_ICONS[1]).unwrap();
        let mut extra = serde_json::Value::Null;
        attach_icon_data(&root, &mut extra);
        assert!(extra
            .get("iconDataUrl")
            .and_then(|v| v.as_str())
            .unwrap()
            .starts_with("data:image/png;base64,"));
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn image_mime_sniffs_bytes_of_mislabelled_icon() {
        let path = Path::new("icon.png");
        assert_eq!(image_mime(DEFAULT_INSTANCE_ICONS[0], path), "image/png");
        assert_eq!(
            image_mime(&[0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10], path),
            "image/jpeg"
        );
        assert_eq!(image_mime(b"GIF89a....", path), "image/gif");
        assert_eq!(
            image_mime(b"RIFF\x10\x00\x00\x00WEBPVP8 ", path),
            "image/webp"
        );
        // Unknown bytes keep the extension-based MIME.
        assert_eq!(
            image_mime(b"not-an-image", Path::new("photo.jpg")),
            "image/jpeg"
        );
        assert_eq!(
            image_mime(b"not-an-image", Path::new("icon.png")),
            "image/png"
        );
    }

    #[test]
    fn file_data_url_uses_real_mime_for_jpeg_saved_as_png() {
        let root = std::env::temp_dir().join(format!("wm-icon-mime-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&root).unwrap();
        let file = root.join("icon.png");
        fs::write(&file, [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46]).unwrap();
        let url = file_data_url(&file).unwrap();
        assert!(url.starts_with("data:image/jpeg;base64,"), "{url}");
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn read_image_file_data_url_accepts_large_picked_picture() {
        let root = std::env::temp_dir().join(format!("wm-icon-big-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&root).unwrap();
        let file = root.join("photo.png");
        let mut bytes = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
        bytes.resize(9 * 1024 * 1024, 0);
        fs::write(&file, &bytes).unwrap();
        assert!(file_data_url(&file).is_none(), "serving cap stays at 8 MB");
        let url = read_image_file_data_url(&file).expect("picked image above 8 MB must still load");
        assert!(url.starts_with("data:image/png;base64,"));
        let _ = fs::remove_dir_all(root);
    }
}
