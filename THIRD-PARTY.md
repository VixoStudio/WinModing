# Third-party notices

## Millida Launcher — Visuals presets

- Source: https://github.com/millida/launcher (GPL-3.0)
- Used files / assets:
  - `public/mode-art/rigs/PVP.webp` → `winmoding-ui/public/visuals/pvp.webp`
  - `public/mode-art/rigs/LIFESTEAL.webp` → `winmoding-ui/public/visuals/crystals.webp`
  - `public/mode-art/rigs/ANARCHY.webp` → `winmoding-ui/public/visuals/anarchy.webp`
- Adapted code and preset data:
  - `src/lib/visualsPreset.ts` and `src/components/VisualsPicker.tsx` → `winmoding-ui/src/utils/visualsPreset.js`, `winmoding-ui/src/components/VisualsPicker.jsx`
  - `src-tauri/src/engine/game/visuals_preset.rs` (format `config/millida-preset.json`) → launch hook in `winmoding-ui/public/bridge.js` (generated from `make_bridge.mjs`)

WinModing is distributed under GPL-3.0-only, which is compatible with the GPL-3.0 license of the original project.

## Millida mod (runtime download)

- Visual presets work through the official Millida mod, which is not bundled with WinModing.
- The launcher downloads the jar at runtime from the Millida CDN (`https://cdn.millida.net/mod/variants.json` → variant for the build's loader and Minecraft version), verifies its SHA-256 from the manifest and installs it into the instance's `mods` folder (`millida-mod-*.jar`).
- The manifest and jars are the property of their authors (Millida); see https://github.com/millida/launcher and https://millida.net.
- On Fabric/Quilt builds the launcher also downloads Fabric API from Modrinth (project `fabric-api`, Apache-2.0) when it is missing, because the Millida mod requires it. The file is installed into the same `mods` folder through the launcher's regular Modrinth installer.
