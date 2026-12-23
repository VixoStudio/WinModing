/**
 * WinModing adapter — AstralRinth profile API surface, our Rust commands underneath.
 */
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { t } from "@/helpers/i18n.js";
import { offline_login } from "@/helpers/auth.js";
import { useNotifications } from "@/store/notifications.js";

function loaderName(loader) {
  if (!loader) return "vanilla";
  if (typeof loader === "string") return loader.toLowerCase();
  return String(loader).toLowerCase();
}

/** Normalize unix-seconds / ms / ISO into an ISO string, or null if never played. */
export function normalizePlayedAt(value) {
  if (value == null || value === "" || value === 0 || value === "0") return null;
  if (typeof value === "string" && Number.isNaN(Number(value)) && !Number.isNaN(Date.parse(value))) {
    return new Date(value).toISOString();
  }
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  // Rust stores unix seconds; dayjs(ms) would show ~1970 ("57 years ago").
  const ms = num < 1e12 ? num * 1000 : num;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime()) || date.getFullYear() < 2000) return null;
  return date.toISOString();
}

export function toProfile(record, extra = {}) {
  const createdUnix = record.createdUnix ?? record.created_unix ?? 0;
  const created = normalizePlayedAt(createdUnix) || new Date().toISOString();
  const loader = loaderName(record.loader)
  const nativeClient = ['pomme', 'horizon', 'win'].includes(loader) ? 'win' : null
  return {
    path: record.id,
    name: extra.name || record.name,
    game_version: record.gameVersion ?? record.game_version,
    loader: nativeClient ? 'win' : loader,
    native_client: nativeClient,
    loader_version: record.loaderVersion ?? record.loader_version ?? null,
    java_major: record.javaMajor ?? record.java_major ?? null,
    install_stage: record.installStage ?? record.install_stage ?? "installed",
    icon_path: extra.iconPath ?? extra.icon_path ?? record.iconPath ?? record.icon_path ?? null,
    iconDataUrl: extra.iconDataUrl ?? extra.icon_data_url ?? null,
    last_played: normalizePlayedAt(
      record.lastPlayed ?? record.last_played ?? extra.lastPlayed ?? extra.last_played,
    ),
    recent_time_played: extra.recentTimePlayed ?? extra.recent_time_played ?? 0,
    submitted_time_played: extra.submittedTimePlayed ?? extra.submitted_time_played ?? 0,
    ignored_updates: extra.ignoredUpdates ?? extra.ignored_updates ?? {},
    last_crash: extra.lastCrash ?? extra.last_crash ?? null,
    date_created: created,
    date_modified: created,
    sort_order: record.sortOrder ?? record.sort_order ?? 0,
    groups: extra.groups ?? record.groups ?? [],
    linked_data: record.linkedData ?? record.linked_data ?? null,
    java_path: extra.javaPath ?? extra.java_path ?? null,
    extra_launch_args: extra.extraLaunchArgs ?? extra.extra_launch_args ?? undefined,
    custom_env_vars: extra.customEnvVars ?? extra.custom_env_vars ?? undefined,
    memory: extra.memory ?? undefined,
    force_fullscreen: extra.forceFullscreen ?? extra.force_fullscreen ?? undefined,
    game_resolution: extra.gameResolution ?? extra.game_resolution ?? undefined,
    hooks: extra.hooks ?? { pre_launch: null, wrapper: null, post_exit: null },
    quick_servers: extra.quickServers ?? extra.quick_servers ?? [],
    quickServers: extra.quickServers ?? extra.quick_servers ?? [],
    // Per-profile account selection; [] means "follow the current launcher account".
    account_ids: Array.isArray(extra.accountIds ?? extra.account_ids)
      ? (extra.accountIds ?? extra.account_ids).map(String).filter(Boolean)
      : [],
    linked_data: extra.linkedData ?? extra.linked_data ?? record.linkedData ?? record.linked_data ?? null,
  };
}

/** Move a profile one step up or down in the library order. */
export async function moveInstance(id, direction) {
  const rows = await invoke("move_instance", { id, direction });
  return Promise.all((rows ?? []).map((row) => withOptions(row)));
}

async function withOptions(record) {
  const extra = await invoke("instance_options", { id: record.id }).catch(() => ({}));
  return toProfile(record, extra ?? {});
}

async function notifyProfile(event, profile) {
  try {
    await emit("profile", {
      uuid: profile.path,
      name: profile.name,
      profile_path: profile.path,
      profile_path_id: profile.path,
      path: profile.path,
      event,
    });
  } catch {
    /* browser / demo */
  }
}

export async function create(name, gameVersion, modloader, loaderVersion, iconPath, skipInstall, autoOptimize) {
  name = String(name ?? "").trim();
  const record = await invoke("create_instance_and_install", {
    request: {
      name,
      gameVersion,
      loader: modloader ?? "vanilla",
      loaderVersion: loaderVersion ?? null,
      javaMajor: null,
      skipInstall: !!skipInstall,
      autoOptimize: !!autoOptimize,
      iconPath: iconPath || null,
    },
  });
  const profile = toProfile(record);
  // Local / data-URL icons: re-apply after install in case options were rewritten.
  // Remote https icons are already downloaded in create_instance_and_install.
  if (iconPath && !/^https?:\/\//i.test(String(iconPath))) {
    await edit_icon(profile.path, iconPath).catch(() => null);
  }
  await notifyProfile("Created", profile);
  return profile.path;
}

export async function duplicate(path) {
  const list = await invoke("list_instances");
  const source = list.find((item) => item.id === path);
  if (!source) throw new Error(`Instance ${path} not found`);
  return create(`${source.name} copy`, source.gameVersion, source.loader, source.loaderVersion, null, false);
}

export async function remove(path) {
  await invoke("delete_instance", { id: path });
  await notifyProfile("Removed", { path, name: path });
}

export async function get(path) {
  const list = await invoke("list_instances");
  const record = list.find((item) => item.id === path);
  if (!record) return null;
  return withOptions(record);
}

export async function get_many(paths) {
  const all = await list();
  return all.filter((item) => paths.includes(item.path));
}

function projectTypeForFolder(folder) {
  const value = String(folder || "").toLowerCase();
  if (value.startsWith("resourcepack")) return "resourcepack";
  if (value.startsWith("shader")) return "shader";
  if (value.startsWith("datapack")) return "datapack";
  return "mod";
}

export async function get_projects(path) {
  const files = (await invoke("list_installed_content", { instanceId: path }).catch(() => [])) ?? [];
  const map = {};
  for (const file of files) {
    if (file.hidden) continue;
    const key = `${file.folder}/${file.fileName ?? file.file_name}`;
    const fileName = file.fileName ?? file.file_name;
    const projectType = projectTypeForFolder(file.folder);
    map[key] = {
      filename: fileName,
      file_name: fileName,
      folder: file.folder,
      project_type: projectType,
      disabled: String(fileName).toLowerCase().endsWith('.disabled'),
      metadata: {
        project_id: file.projectId ?? file.project_id,
        version_id: file.versionId ?? file.version_id ?? null,
        version_number: file.versionNumber ?? file.version_number ?? null,
        source: file.source,
        project_type: projectType,
        icon_url: file.iconUrl ?? file.icon_url ?? null,
      },
    };
  }
  return map;
}

export async function get_full_path(path) {
  return invoke("instance_full_path", { id: path });
}

export async function get_mod_full_path(path, projectPath) {
  const base = await get_full_path(path);
  return `${base}\\${projectPath}`;
}

export async function get_optimal_jre_key(path) {
  if (!path) return { path: "" };
  const profile = await get(path).catch(() => null);
  return { path: profile?.java_path || "" };
}

export async function list() {
  const records = await invoke("list_instances");
  return Promise.all(records.map(withOptions));
}

export async function check_installed(path, projectId) {
  return invoke("content_is_installed", { instanceId: path, projectId });
}

export async function install(path) {
  const profile = await get(path);
  if (!profile) throw new Error(`Instance ${path} not found`);
  await invoke("install_game", { versionId: profile.game_version });
  const major = profile.java_major || 21;
  try {
    await invoke("install_java", { major });
  } catch {
    /* java may already exist */
  }
  await notifyProfile("Edited", profile);
}

export async function update_all() {
  return {};
}

export async function update_project(path, _projectPath, extra = {}) {
  return invoke("install_content", {
    request: {
      instanceId: path,
      projectId: extra.projectId || extra.id,
      versionId: extra.versionId || null,
      source: extra.source || "modrinth",
      projectType: extra.project_type || extra.projectType || "mod",
    },
  });
}

export async function add_project_from_version(path, versionId, extra = {}) {
  const source = String(extra.source || "").toLowerCase();
  const projectId = extra.projectId || extra.project_id || extra.id;
  const isCurse =
    source.includes("curse") ||
    (projectId &&
      (/^\d+$/.test(String(projectId).replace(/^cf-/i, "")) ||
        String(projectId).toLowerCase().startsWith("cf-")));
  if (projectId && isCurse) {
    return invoke("install_content", {
      request: {
        instanceId: path,
        projectId: String(projectId),
        versionId: versionId || null,
        source: "curseforge",
        projectType: extra.project_type || extra.projectType || "mod",
      },
    });
  }
  if (projectId && source && !source.includes("modrinth") && versionId) {
    return invoke("install_content", {
      request: {
        instanceId: path,
        projectId: String(projectId),
        versionId,
        source: source || "modrinth",
        projectType: extra.project_type || extra.projectType || "mod",
      },
    });
  }
  return invoke("add_project_from_version", { instanceId: path, versionId });
}

export async function add_project_from_path(path, filePath, projectType = "mod") {
  const file = typeof filePath === "string" ? filePath : filePath?.path || filePath;
  if (!path || !file) return null;
  return invoke("install_content_from_path", {
    instanceId: path,
    path: String(file),
    projectType: projectType || "mod",
  });
}

export async function toggle_disable_project(path, projectPath) {
  return invoke("toggle_disable_content", { instanceId: path, projectPath });
}

export async function remove_project(path, projectPath) {
  await invoke("remove_content", { instanceId: path, projectPath });
}

export async function update_managed_modrinth_version() {}

export async function update_repair_modrinth(path) {
  return install(path);
}

export async function get_pack_export_candidates(path) {
  return (await invoke("list_pack_export_candidates", { id: path })) ?? [];
}

export async function export_profile_mrpack(
  path,
  outputPath,
  files = [],
  version = "1.0.0",
  description = "",
  name = "",
) {
  return invoke("export_modpack", {
    id: path,
    outputPath,
    files,
    version,
    description,
    name,
  });
}

export async function run(path, server) {
  const profile = await get(path)
  if (['pomme', 'horizon', 'win'].includes(String(profile?.native_client || '').toLowerCase())) {
    // Pass the chosen account's identity so the client plays as that player
    // instead of forcing its own Microsoft sign-in gate.
    const accounts = await invoke("list_accounts").catch(() => []);
    const stored = localStorage.getItem("winmoding.defaultUser");
    const account =
      (stored && accounts.find((item) => item.id === stored)) || accounts[0] || null;
    let username = account?.username || null;
    let uuid = account?.uuid || null;
    if (!username) {
      // No account selected — create a local offline profile on the fly.
      const offlineName = prompt(t("accounts.offlinePrompt") || "Введите ник для оффлайн-аккаунта:");
      if (offlineName && offlineName.trim()) {
        const created = await offline_login(offlineName.trim());
        username = created.username;
        uuid = created.uuid;
      }
    }
    return invoke('launch_native_client', {
      client: 'win',
      server: server || null,
      username: username || null,
      uuid: uuid || null,
    })
  }
  const accounts = (await invoke("list_accounts").catch(() => [])) ?? [];
  const stored = localStorage.getItem("winmoding.defaultUser");
  const currentId =
    (stored && accounts.find((item) => item.id === stored)?.id) || accounts[0]?.id || null;
  // Per-profile account list; empty means "use the account I'm currently on".
  const explicitIds = (Array.isArray(profile?.account_ids) ? profile.account_ids : [])
    .map((id) => String(id))
    .filter((id, index, list) => id && list.indexOf(id) === index);
  let selectedIds = explicitIds.filter((id) => accounts.some((item) => item.id === id));
  if (selectedIds.length === 0 && currentId) {
    selectedIds = [currentId];
  }
  if (selectedIds.length === 0) {
    // No account selected — create a local offline profile on the fly.
    const offlineName = prompt(t("accounts.offlinePrompt") || "Введите ник для оффлайн-аккаунта:");
    if (!offlineName || !offlineName.trim()) {
      throw new Error(t("accounts.needSignIn"));
    }
    const created = await offline_login(offlineName.trim());
    selectedIds = [created.id];
  }

  const receipts = [];
  const failures = [];
  for (const accountId of selectedIds) {
    const account = accounts.find((item) => item.id === accountId);
    const label = account?.username || accountId;
    try {
      const receipt = await invoke("launch_game", {
        instanceId: path,
        accountId,
        xmxMb: null,
        server: server || null,
      });
      receipts.push(receipt);
      try {
        await emit("process", {
          uuid: String(receipt.pid),
          pid: receipt.pid,
          event: "Launched",
          message: `Minecraft started (${receipt.username || label})`,
          profile_path_id: path,
        });
      } catch {
        /* ignore */
      }
    } catch (error) {
      failures.push(`${label}: ${error?.message || error}`);
    }
  }
  if (receipts.length === 0) {
    throw new Error(
      failures.join("; ") || t("accounts.launchFailed") || "Could not start Minecraft",
    );
  }
  if (failures.length > 0) {
    try {
      useNotifications().addNotification({
        title: t("accounts.partialLaunchTitle") || "Some accounts did not start",
        text: failures.join("; "),
        type: "error",
      });
    } catch {
      console.warn("[WinModing] partial launch failures:", failures);
    }
  }
  return receipts[0].pid;
}

export async function kill(path) {
  await invoke("stop_game", { instanceId: path });
  try {
    await emit("process", {
      uuid: path,
      pid: 0,
      event: "Finished",
      message: "Stopped",
      profile_path_id: path,
    });
  } catch {
    /* ignore */
  }
}

export async function edit(path, editProfile) {
  const patch = { ...(editProfile || {}) };
  if (Object.prototype.hasOwnProperty.call(patch, "iconPath") && Object.prototype.hasOwnProperty.call(patch, "icon_path")) {
    delete patch.icon_path;
  }
  const record = await invoke("update_instance", { id: path, patch });
  const profile = await withOptions(record);
  await notifyProfile("Edited", profile);
  return profile;
}

export async function edit_icon(path, iconPath) {
  return edit(path, { iconPath: iconPath || "" });
}
