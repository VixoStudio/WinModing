import { invoke } from "@tauri-apps/api/core";

export async function get_by_profile_path(path) {
  try {
    const running = await invoke("instance_is_running", { id: path });
    return running ? [path] : [];
  } catch {
    return [];
  }
}

export async function get_all() {
  try {
    const instances = (await invoke("list_instances")) ?? [];
    const rows = await Promise.all(
      instances.map(async (record) => {
        const running = await invoke("instance_is_running", { id: record.id }).catch(() => false);
        if (!running) return null;
        return {
          uuid: record.id,
          pid: 0,
          profile_path: record.id,
          profile_path_id: record.id,
          event: "Launched",
          message: "Minecraft is running",
        };
      }),
    );
    return rows.filter(Boolean);
  } catch {
    return [];
  }
}

export async function kill(uuid) {
  await invoke("stop_game", { instanceId: uuid });
}
