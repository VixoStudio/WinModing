# WinModing

**A Modrinth App fork with CurseForge, RF-friendly relays, and in-launcher servers.**

WinModing is a Windows desktop launcher based on the Modrinth App UI (Theseus / AstralRinth lineage), extended for players who need Modrinth **and** CurseForge in one place — including networks where official APIs are unreliable. You never paste API keys. Microsoft login uses the public Minecraft Xbox client.

<p align="center">
  <img src="src-tauri/icons/icon-256.png" alt="WinModing" width="128" height="128">
</p>

![WinModing](docs/screenshots/mods.png)

## What you get

- **Modrinth fork UI** — familiar Browse / Library / instance flow from the Modrinth App family
- **Modrinth + CurseForge** in the same catalog (or one source at a time)
- **RF / restricted-network bypasses** — Millida Modrinth & CurseForge relays on both `api.millida.net` and `api.millida.trade`, official hosts and mirrors raced in parallel when `api.modrinth.com` / ForgeCDN stall; the fastest working route per host family is measured and saved to `net-routes.json`, then always tried first on later requests and after restarts. Catalog icons are cached on disk and prefetched per page
- **Servers in the launcher** — curated RF + abroad list, Millida rating catalogue, custom IPs, native Java SLP ping, one-click join into a selected profile
- Isolated profiles: mods, saves, and config stay per instance
- From Browse (not inside a profile), **Download only** saves jars into the launcher folder, not into a Minecraft instance
- **Vanilla, Fabric, and Quilt** Java profiles (Forge and NeoForge are not supported yet and are rejected with a clear message instead of creating a broken profile)
- **Multi-account launch in one profile**: on a profile page, the arrow next to **Play** opens the profile account list. By default it uses the current launcher account; check several accounts and **Play** starts one Minecraft window per account at the same time (each with its own nickname/session, own natives folder and process slot). Stop closes all windows of that profile
- **Official Minecraft up to date**: downloads the vanilla manifest, client, libraries, assets and log4j config; supports the new native layout and Java 25 (Minecraft 26.x), Java 21/17/8 auto-install from Adoptium, and the correct x64/arm64/x86 natives selection
- **Modpacks**: install `.mrpack` (Modrinth) and CurseForge `.zip` packs as new profiles with files, overrides and pack icon; export any profile to `.mrpack` from instance options; drop a `.mrpack` file into the Create Profile dialog
- **Import from other launchers**: MultiMC, Prism Launcher, GDLauncher, ATLauncher and CurseForge App (Fabric / Quilt / Vanilla profiles; copies mods, configs, saves, resource packs and shader packs)
- **Local servers**: download and manage Paper, Fabric or Vanilla server jars, pick a Java runtime automatically, start/stop with a real `stop` command and configurable port
- Microsoft, Ely.by, and offline accounts — no Azure app setup
- Optional Fabric/Quilt **auto-optimize** pack (version-matched Sodium/Lithium/… only — no mismatched jars)
- Skin wardrobe with 3D preview (`skinview3d`)
- Discord Rich Presence: while you are in the launcher Discord shows **Playing WinModing** with the WinModing icon, “В лаунчере” / `Аккаунт: <username>` and a timer; while the game runs it shows **Playing WinModing** with the profile name / `Аккаунт: <username>` (+ elapsed time). If Discord is started later, the presence connects within a few seconds. With our own Discord Application ID set in Settings, the icon is taken from its uploaded Rich Presence asset `winmoding_v2`; without it the public Minecraft application and an external icon URL are used
- Account manager in the Modrinth App style: account chooser with avatars, sign-in method picker (Microsoft device code, Ely.by, Offline), inline validation and polished modals; other accounts are removed with a trash-can button (tooltip “Удалить аккаунт”)
- **Official-launcher launch for Microsoft accounts**: licensed accounts are started exactly like the official Minecraft Launcher (`-Dminecraft.launcher.brand=minecraft-launcher`, official launcher version, `--clientId`, `--xuid` from Xbox, `--userType msa`)
- **Skins**: download any player's skin by nickname straight from Mojang into the wardrobe, and save any skin as PNG into `%LOCALAPPDATA%\WinModing\downloads\skins`
- **Gallery**: a separate sidebar section with in-game screenshots and recorded video clips (`screenshots`, `clips` and `recordings` folders of all profiles) - video cards with poster previews, an in-app video player in the lightbox, photo/video filter, grouping by date or profile, full-size lightbox with previous/next, **open folder** for the selected photo or video (Explorer selects the file), and delete
- **In-game screenshot key**: choose F1–F12 in Settings; the chosen key is written to the profile's `options.txt` (`key_key.screenshot`) on every launch
- **Third-party mods are not Modrinth**: jars added with “From file” stay local — they are tagged “Локальный” / “Local”, are not linked to a Modrinth project page and are not looked up in the Modrinth catalog; their real icons are extracted from `fabric.mod.json`, `quilt.mod.json`, `mods.toml`, `mcmod.info` or `pack.png` inside the jar
- **Page switcher at the top and bottom** of the profile content list
- Playtime on the profile, in hours, last launch and total time in Stats
- **Modrinth page**: sign in with a Modrinth Personal Access Token (stored only on this PC), view your profile and projects, look up other Modrinth users and popular authors, export any build as `.mrpack` to share; Modrinth has no friends/DM API, so builds are shared as files
- No telemetry, analytics, or ads

## Requirements

- Windows 10 or 11
- [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/)

To build from source: Rust 1.77+ and Node.js 20+.

## Install

Download **WinModing.exe** from [Releases](https://github.com/VixoStudio/WinModing/releases). Put a shortcut wherever you like; user data stays under `%LOCALAPPDATA%\WinModing`.

## Networks with restricted access (RF)

WinModing never requires API keys for Modrinth or CurseForge. All catalog, metadata and file downloads go through a shared HTTP pool that automatically tries direct hosts and configured relays/mirrors:

- **Modrinth API**: official `api.modrinth.com` → staging → Millida relay (`/v2/launcher/mr/v2/...`) → public mirrors
- **CurseForge API**: official `api.curseforge.com` → Millida relay (`/v2/launcher/cf/v1/...`) with a bundled public key; CDN files fall back to `edge.forgecdn.net`
- **Loader / Fabric meta, Mojang, Paper, GitHub** have mirror fallbacks; non-JSON or HTML block pages are rejected as errors instead of being treated as success
- A custom **Settings → Proxy** (`http://`, `socks5h://`, `user:pass@host:port`) is applied immediately to every client, and `socks5h` also routes DNS through the proxy
- Changing the proxy or custom data folder rebuilds the HTTP pool in place; **Settings → Clear cache** purges downloaded media and cached API JSON

## Build

```bash
npm install --legacy-peer-deps
npm install --prefix winmoding-ui
npm run build:ui
cd src-tauri
cargo build --release
```

Development:

```bash
npm install --legacy-peer-deps
npm run tauri dev
```

The release binary is `WinModing.exe`. Bundled installers: `npm run tauri build` (runs `build:ui` and creates the NSIS installer in `src-tauri/target/release/bundle/nsis`).

## User data

| Path | Contents |
| --- | --- |
| `%LOCALAPPDATA%\WinModing` | Instances, Java runtimes, metadata, database |
| `%LOCALAPPDATA%\WinModing\instances\<id>` | One Minecraft profile |
| `%LOCALAPPDATA%\WinModing\downloads` | Jars saved from Browse without installing into a profile |
| `%LOCALAPPDATA%\WinModing\pack-cache` | Temporary modpack archives while a `.mrpack` / CurseForge pack is being installed |

## Disclaimer

WinModing is not affiliated with Mojang, Microsoft, Modrinth, CurseForge, Millida, or AstralRinth. Minecraft is a trademark of Mojang Synergies AB. Catalog relays are used only to reach public mod/server metadata and files; they are not an official Modrinth or CurseForge product.

## License

WinModing is free software licensed under the [GNU General Public License v3.0](LICENSE).

The UI under `packages/` is vendored from Modrinth (Theseus) / AstralRinth and is also GPL-3.0.
