import { invoke } from "@tauri-apps/api/core";

export async function get_default_launcher_path(launcher) {
  const path = await invoke("import_default_launcher_path", {
    launcher: String(launcher || ""),
  });
  return path || null;
}

export async function get_importable_instances(launcher, path) {
  if (!path) return [];
  return (await invoke("import_list_instances", {
    launcher: String(launcher || ""),
    path: String(path),
  })) ?? [];
}

export async function import_instance(launcher, path, profile) {
  return invoke("import_instance_from_launcher", {
    launcher: String(launcher || ""),
    path: String(path || ""),
    profile: String(profile || ""),
  });
}

export async function is_valid_importable_instance(launcher, path, profile) {
  const instances = await get_importable_instances(launcher, path).catch(() => []);
  return instances.includes(profile);
}
