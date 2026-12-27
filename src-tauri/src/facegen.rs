//! Flat 2D player faces from skin textures (64×64 PNG, nearest-neighbour upscale).

use std::io::Cursor;

use image::{imageops, DynamicImage, ImageBuffer, ImageFormat, Rgba};

/// Crop the flat 2D front face of a classic/slim Minecraft skin and upscale it
/// to a 64×64 RGBA PNG. Base head is at (8,8) 8×8 and the hat overlay at (40,8) 8×8.
pub fn face_from_skin_png(skin_bytes: &[u8]) -> Option<Vec<u8>> {
    let img = image::load_from_memory(skin_bytes).ok()?.to_rgba8();
    let (w, h) = img.dimensions();
    if w < 64 || h < 32 {
        return None;
    }
    let scale = (w / 64).max(1);
    let has_outer = h >= 64 * scale;
    let texel = |ux: u32, uy: u32| -> Rgba<u8> {
        let x = (ux * scale).min(w - 1);
        let y = (uy * scale).min(h - 1);
        *img.get_pixel(x, y)
    };

    let mut face: ImageBuffer<Rgba<u8>, Vec<u8>> =
        ImageBuffer::from_pixel(8, 8, Rgba([0u8, 0, 0, 0]));
    for y in 0..8u32 {
        for x in 0..8u32 {
            let base = texel(8 + x, 8 + y);
            if !has_outer {
                face.put_pixel(x, y, base);
                continue;
            }
            let top = texel(40 + x, 8 + y);
            let fa = top[3] as f32 / 255.0;
            let ba = base[3] as f32 / 255.0;
            let oa = fa + ba * (1.0 - fa);
            if oa <= 0.0 {
                face.put_pixel(x, y, Rgba([0, 0, 0, 0]));
                continue;
            }
            let mix = |c1: u8, c2: u8| -> u8 {
                (((c1 as f32 * fa) + (c2 as f32 * ba * (1.0 - fa))) / oa)
                    .round()
                    .clamp(0.0, 255.0) as u8
            };
            face.put_pixel(
                x,
                y,
                Rgba([
                    mix(top[0], base[0]),
                    mix(top[1], base[1]),
                    mix(top[2], base[2]),
                    (oa * 255.0).round().clamp(0.0, 255.0) as u8,
                ]),
            );
        }
    }

    let scaled = imageops::resize(&face, 64, 64, imageops::FilterType::Nearest);
    encode_png(&DynamicImage::ImageRgba8(scaled))
}

fn encode_png(img: &DynamicImage) -> Option<Vec<u8>> {
    let mut out = Cursor::new(Vec::new());
    img.write_to(&mut out, ImageFormat::Png).ok()?;
    Some(out.into_inner())
}

/// Deterministic 64×64 PNG head from username/uuid seed. Never the launcher icon.
pub fn procedural_face_png(seed: &str) -> Vec<u8> {
    let mut hash: u32 = 2166136261;
    for byte in seed.bytes() {
        hash ^= u32::from(byte);
        hash = hash.wrapping_mul(16777619);
    }
    let alex = hash & 1 == 1;
    let skin = if alex {
        Rgba([0xF2_u8, 0xC0_u8, 0x9A_u8, 0xFF])
    } else {
        Rgba([0xC6_u8, 0x86_u8, 0x42_u8, 0xFF])
    };
    let hair = if alex {
        Rgba([0x3B_u8, 0x2A_u8, 0x1A_u8, 0xFF])
    } else {
        Rgba([0x59_u8, 0x3D_u8, 0x29_u8, 0xFF])
    };
    let shade = Rgba([
        skin[0].saturating_sub(28),
        skin[1].saturating_sub(28),
        skin[2].saturating_sub(28),
        255,
    ]);
    let eye_white = Rgba([0xF0, 0xF0, 0xF0, 0xFF]);
    let eye = Rgba([
        40 + ((hash >> 8) & 0x3F) as u8,
        60 + ((hash >> 14) & 0x3F) as u8,
        90 + ((hash >> 20) & 0x3F) as u8,
        255,
    ]);
    let mouth = Rgba([0x6A, 0x3A, 0x2A, 0xFF]);

    let img: ImageBuffer<Rgba<u8>, Vec<u8>> = ImageBuffer::from_fn(8, 8, |x, y| {
        // Hair band
        if y <= 1 {
            return hair;
        }
        // Eyes
        if y == 3 && (x == 1 || x == 2 || x == 5 || x == 6) {
            return eye_white;
        }
        if y == 3 && (x == 2 || x == 5) {
            return eye;
        }
        // Brow / shade
        if y == 2 && (x == 1 || x == 2 || x == 5 || x == 6) {
            return shade;
        }
        // Mouth
        if y == 5 && (2..=5).contains(&x) {
            return mouth;
        }
        // Side shade
        if x == 0 || x == 7 {
            return shade;
        }
        skin
    });
    let scaled = imageops::resize(&img, 64, 64, imageops::FilterType::Nearest);
    encode_png(&DynamicImage::ImageRgba8(scaled)).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn procedural_face_is_png() {
        let bytes = procedural_face_png("Steve");
        assert!(bytes.len() > 64);
        assert_eq!(&bytes[0..8], b"\x89PNG\r\n\x1a\n");
        let other = procedural_face_png("Alex");
        assert_ne!(bytes, other);
    }

    #[test]
    fn face_from_skin_is_flat_2d_front_face() {
        let mut skin: ImageBuffer<Rgba<u8>, Vec<u8>> =
            ImageBuffer::from_pixel(64, 64, Rgba([0, 0, 0, 0]));
        for y in 0..8u32 {
            for x in 0..8u32 {
                let color = match (x, y) {
                    (0, 0) => Rgba([255, 0, 0, 255]),
                    (7, 7) => Rgba([0, 255, 0, 255]),
                    _ => Rgba([10, 20, 30, 255]),
                };
                skin.put_pixel(8 + x, 8 + y, color);
            }
        }
        // Hat overlay on the top-left texel: opaque blue wins over the base red.
        skin.put_pixel(40, 8, Rgba([0, 0, 255, 255]));
        let skin_bytes = encode_png(&DynamicImage::ImageRgba8(skin)).unwrap();
        let face_bytes = face_from_skin_png(&skin_bytes).unwrap();
        let out = image::load_from_memory(&face_bytes).unwrap().to_rgba8();
        assert_eq!(out.dimensions(), (64, 64));
        assert_eq!(*out.get_pixel(0, 0), Rgba([0, 0, 255, 255]));
        assert_eq!(*out.get_pixel(63, 63), Rgba([0, 255, 0, 255]));
        assert_eq!(*out.get_pixel(32, 32), Rgba([10, 20, 30, 255]));
        // Every pixel belongs to the flat 8×8 → 64×64 nearest-neighbour grid.
        assert_eq!(*out.get_pixel(7, 7), Rgba([0, 0, 255, 255]));
        assert_eq!(*out.get_pixel(56, 56), Rgba([0, 255, 0, 255]));
    }
}
