import { invoke } from "@tauri-apps/api/core";

/**
 * Install a Modrinth `.mrpack` or CurseForge modpack as a new profile, including
 * all files and overrides. The Rust side resolves the game version, loader and pack name.
 */
export async function install(projectId, versionId, _packTitle, _iconUrl, source = null) {
  const record = await invoke("install_modpack", {
    projectId: String(projectId || ""),
    versionId: versionId ? String(versionId) : null,
    source: source || null,
  });
  return record?.id ?? record?.path ?? null;
}

export async function install_from_file(path) {
  const record = await invoke("install_modpack_file", { path: String(path) });
  return record?.id ?? record?.path ?? null;
}
