const API_MAP = {
  "bedrock": [
    "versions",
    "instanceStatus",
    "setVersion",
    "openBackups",
    "status",
    "openStore"
  ],
  "appearance": [
    "pickBackground",
    "getBackground",
    "clearBackground",
    "pickSceneBackground",
    "getSceneBackground",
    "clearSceneBackground",
    "setZoom"
  ],
  "window": [
    "minimize",
    "maximizeToggle",
    "close",
    "isMaximized",
    "refocus",
    "onMaximizedChange"
  ],
  "settings": [
    "get",
    "set"
  ],
  "dataFolders": [
    "info",
    "choose",
    "reset",
    "open"
  ],
  "java": [
    "check",
    "list",
    "browse"
  ],
  "app": [
    "getVersion",
    "takePendingLaunch",
    "onLaunchRequest",
    "createShortcut"
  ],
  "horizonNative": [
    "status",
    "setProfile",
    "setGithubToken",
    "clearGithubToken",
    "build",
    "onProgress",
    "onDone"
  ],
  "horizonMods": [
    "list",
    "setEnabled",
    "remove",
    "pickFiles",
    "installGithub",
    "installDropped",
    "catalog",
    "installProject"
  ],
  "lobby": [
    "act",
    "matches",
    "pack",
    "tunnel",
    "configure",
    "open",
    "close",
    "onTunnel"
  ],
  "friends": [
    "live",
    "onLive",
    "chat",
    "onMessage",
    "list",
    "request",
    "respond"
  ],
  "license": [
    "status",
    "login",
    "tgStart",
    "tgStatus",
    "tgFinish",
    "refresh",
    "logout",
    "onChanged"
  ],
  "updater": [
    "check",
    "download",
    "install",
    "onAvailable",
    "onProgress"
  ],
  "system": [
    "totalMemoryMb"
  ],
  "auth": [
    "getAccount",
    "listAccounts",
    "switchAccount",
    "login",
    "loginOffline",
    "logout",
    "onStatus"
  ],
  "mc": [
    "versionManifest",
    "fabricLoaders",
    "quiltLoaders",
    "forgeLoaders",
    "neoforgeLoaders"
  ],
  "instances": [
    "list",
    "create",
    "rename",
    "delete",
    "duplicate",
    "export",
    "pickPack",
    "importPackFile",
    "onImportProgress",
    "setIcon",
    "iconPresets",
    "pickDraftIcon",
    "setIconPreset",
    "setFolder",
    "setSection",
    "mergeIntoFolder",
    "updateInstall",
    "updateJava",
    "horizonReleases",
    "setHorizonVersion",
    "updateMemory",
    "setPinned",
    "repair",
    "onRepairProgress",
    "getSize",
    "openFolder",
    "listSaves",
    "getSaveSizes",
    "deleteSave",
    "setWorldPinned",
    "listLogFiles",
    "redactLog",
    "readLogFile",
    "isRunning",
    "runningIds",
    "runningStartTimes",
    "getLiveLog",
    "lanPort",
    "onLanPort",
    "launch",
    "stop",
    "onProgress",
    "onLog",
    "onExit",
    "onCrash",
    "getLastCrash",
    "clearCrash",
    "openCrashReport",
    "resolveCrashMods",
    "applyModFix",
    "checkPackUpdate",
    "updatePack"
  ],
  "installs": [
    "control"
  ],
  "importers": [
    "detect",
    "size",
    "import",
    "addFolder",
    "onImportProgress"
  ],
  "translate": [
    "texts"
  ],
  "presence": [
    "set"
  ],
  "worldmap": [
    "info",
    "tile"
  ],
  "monitor": [
    "history",
    "onSample"
  ],
  "stats": [
    "get",
    "clearInstance"
  ],
  "genderMod": [
    "detect",
    "look",
    "get",
    "set"
  ],
  "freshMoves": [
    "status",
    "apply"
  ],
  "sharedServers": [
    "get",
    "add",
    "remove",
    "move",
    "importFrom",
    "status",
    "applyTo"
  ],
  "masterOptions": [
    "get",
    "set",
    "clear",
    "status",
    "capture",
    "apply"
  ],
  "recap": [
    "saveCard"
  ],
  "modrinth": [
    "installModpack",
    "installMod",
    "onInstallProgress"
  ],
  "curseforge": [
    "setKey",
    "checkKey",
    "search",
    "getCategories",
    "getMod",
    "getModDetails",
    "getDescription",
    "getChangelog",
    "getModFiles",
    "installMod",
    "installModpack",
    "onInstallProgress"
  ],
  "technic": [
    "search",
    "getModpack",
    "getBuilds",
    "getBuild",
    "installModpack",
    "onInstallProgress"
  ],
  "modPresets": [
    "list",
    "save",
    "remove",
    "preview",
    "apply"
  ],
  "content": [
    "list",
    "toggle",
    "delete",
    "addFiles",
    "addDropped",
    "checkUpdate",
    "applyUpdate"
  ],
  "files": [
    "list",
    "delete",
    "rename",
    "mkdir",
    "open",
    "reveal",
    "addFiles",
    "copyInDropped",
    "search",
    "createFile",
    "readText",
    "writeText"
  ],
  "shell": [
    "openExternal"
  ],
  "premium": [
    "status",
    "setNickColor"
  ],
  "skins": [
    "onChanged",
    "publishOffline",
    "winterGiftStatus",
    "claimWinterGift",
    "listCapes",
    "setCustomCape",
    "setHearts",
    "list",
    "add",
    "delete",
    "apply",
    "applyOffline",
    "setVariant",
    "setEquippedVariant",
    "setCape"
  ],
  "screenshots": [
    "list",
    "thumbnail",
    "full",
    "save",
    "saveMany",
    "copy",
    "original",
    "saveEdited",
    "copyBytes",
    "delete",
    "reveal"
  ],
  "recents": [
    "worlds",
    "servers",
    "dismiss"
  ],
  "instanceServers": [
    "list",
    "add",
    "delete",
    "setPinned"
  ],
  "schematics": [
    "list",
    "preview",
    "voxels",
    "materials",
    "textures",
    "delete",
    "copyTo",
    "saveAs",
    "import"
  ],
  "folders": [
    "list",
    "create",
    "rename",
    "iconPresets",
    "pickDraftIcon",
    "setIcon",
    "setIconPreset",
    "delete",
    "setPinned",
    "setSection"
  ],
  "hardmine": [
    "status",
    "state",
    "play",
    "onProgress"
  ],
  "sections": [
    "list",
    "create",
    "rename",
    "delete",
    "reorder"
  ]
};

(function () {
  const T = window.__TAURI_INTERNALS__ || {};
  const invoke = (cmd, args = {}) =>
    T.invoke ? T.invoke(cmd, args) : Promise.reject(new Error('Tauri IPC unavailable'));
  const cfs = (p) => {
    const s = String(p || '');
    if (!s) return '';
    if (/^(https?:|data:|blob:)/i.test(s)) return s;
    return T.convertFileSrc ? T.convertFileSrc(s.replace(/\\/g, '/')) : s;
  };
  const b64ToBytes = (url) => {
    const i = String(url || '').indexOf(',');
    if (i < 0) return new Uint8Array();
    const raw = atob(String(url).slice(i + 1));
    const out = new Uint8Array(raw.length);
    for (let j = 0; j < raw.length; j++) out[j] = raw.charCodeAt(j);
    return out;
  };
  const friendlyIconError = (e) => {
    const raw = String((e && e.message) || e || '');
    if (/could not read image|unsupported image type|No such file/i.test(raw)) {
      return 'Не удалось прочитать картинку: подойдёт PNG, JPG, WebP или GIF до 25 МБ.';
    }
    return raw || 'Не удалось обработать картинку.';
  };
  // Native picker owned by the app window (plugin dialog): unlike a free-standing rfd dialog it never opens behind the launcher.
  // Falls back to the built-in pick_path command if the dialog plugin is unavailable for any reason.
  const pickPath = async (opts = {}) => {
    const directory = !!opts.directory;
    const multiple = !!opts.multiple;
    const filters = Array.isArray(opts.filters) ? opts.filters.filter(Boolean) : [];
    try {
      const options = { directory, multiple };
      if (filters.length) options.filters = [{ name: 'Файлы', extensions: filters }];
      const picked = await invoke('plugin:dialog|open', { options });
      if (picked === null || picked === undefined || picked === '' || (Array.isArray(picked) && picked.length === 0)) return null;
      return picked;
    } catch {
      return invoke('pick_path', { directory, multiple, filters });
    }
  };
  const dataUrlFrom = async (fullPath) => {
    if (!fullPath) return null;
    try {
      return await invoke('read_image_data_url', { path: String(fullPath) });
    } catch {
      return null;
    }
  };

  // Every desktop preload API method exists so the React UI never crashes on a missing namespace
  // so the unmodified React UI never crashes on a missing namespace.
  const api = {};
  for (const [ns, fns] of Object.entries(API_MAP)) {
    api[ns] = {};
    for (const fn of fns) {
      api[ns][fn] = (...args) => {
        if (/^on[A-Z]/.test(fn)) return () => () => {};
        if (ns === 'license' && fn === 'status') {
          return Promise.resolve({ valid: true, username: 'WinModing', needsLogin: false });
        }
        if (/^(list|search|history)/.test(fn)) return Promise.resolve([]);
        if (/^(set|save|delete|remove|clear|rename|create|add|apply|toggle|update|install|copy|import|start|stop|launch|refresh)/.test(fn)) {
          return Promise.resolve({ ok: true });
        }
        if (/^is[A-Z]/.test(fn)) return Promise.resolve(false);
        return Promise.resolve({});
      };
    }
  }

  const EVENTS = new Map();
  const listen = (key) => (fn) => {
    if (typeof fn !== 'function') return () => {};
    if (!EVENTS.has(key)) EVENTS.set(key, new Set());
    EVENTS.get(key).add(fn);
    return () => EVENTS.get(key)?.delete(fn);
  };
  const emit = (key, payload) => {
    for (const fn of EVENTS.get(key) || []) {
      try { fn(payload); } catch {}
    }
  };
  for (const [ns, fns] of Object.entries(API_MAP)) {
    for (const fn of fns) {
      if (/^on[A-Z]/.test(fn)) api[ns][fn] = listen(`${ns}.${fn}`);
    }
  }

  const DEFAULT_KEY = 'winmoding.defaultUser';
  const activeId = () => {
    try { return localStorage.getItem(DEFAULT_KEY) || null; } catch { return null; }
  };
  const setActiveId = (id) => {
    try { if (id) localStorage.setItem(DEFAULT_KEY, id); else localStorage.removeItem(DEFAULT_KEY); } catch {}
  };
  const mapAccount = (a, active) => ({
    id: a.id,
    kind: a.kind,
    type: a.kind === 'microsoft' ? 'microsoft' : (a.kind === 'ely' ? 'ely' : 'offline'),
    name: a.username,
    nick: a.username,
    username: a.username,
    uuid: a.uuid,
    isMain: !!active,
    sessionOk: !!a.sessionOk,
    skinUrl: null,
  });
  const loadAccounts = async () => {
    const list = (await invoke('list_accounts')) || [];
    const sel = activeId();
    return list.map((a, i) => mapAccount(a, sel ? a.id === sel : i === 0));
  };

  api.platform = 'win32';
  api.arch = 'x64';
  api.app.getVersion = async () => {
    try {
      const v = await invoke('plugin:app|version');
      if (v) return String(v);
    } catch { /* fall through */ }
    return '0.3.10';
  };
  api.app.createShortcut = () => Promise.resolve({ ok: true });
  api.app.onLaunchRequest = () => () => {};
  api.app.takePendingLaunch = () => Promise.resolve(null);

  api.window.minimize = () => invoke('wm_window_minimize');
  api.window.maximizeToggle = () => invoke('wm_window_maximize_toggle');
  api.window.isMaximized = () => invoke('wm_window_is_maximized').catch(() => false);
  api.window.close = () => invoke('wm_window_close');
  api.window.refocus = () => invoke('show_window');
  api.window.onMaximizedChange = () => () => {};

  api.shell.openExternal = (arg) => {
    const url = typeof arg === 'string' ? arg : (arg?.url || arg?.href || '');
    return url ? invoke('open_external', { url: String(url) }).then(() => ({ ok: true })).catch((e) => ({ ok: false, error: String(e) })) : Promise.resolve({ ok: false });
  };

  api.auth.getAccount = async () => {
    const list = await loadAccounts();
    return list.find((a) => a.isMain) || list[0] || null;
  };
  api.auth.listAccounts = async () => ({ accounts: await loadAccounts() });
  api.auth.login = async () => {
    const a = await invoke('login_msa');
    setActiveId(a?.id);
    await invoke('discord_set_account', { account: a?.username || null }).catch(() => {});
    return mapAccount(a, true);
  };
  api.auth.loginOffline = async (nameOrObj) => {
    const name = typeof nameOrObj === 'string' ? nameOrObj : nameOrObj?.name || nameOrObj?.nick;
    const a = await invoke('login_offline', { username: String(name || '') });
    setActiveId(a?.id);
    await invoke('discord_set_account', { account: a?.username || null }).catch(() => {});
    return mapAccount(a, true);
  };
  api.auth.logout = async (id) => {
    await invoke('remove_account', { id: String(id || '') });
    if (activeId() === id) setActiveId(null);
    return { ok: true };
  };
  api.auth.switchAccount = async (id) => {
    const list = await loadAccounts();
    const hit = list.find((a) => a.id === id);
    if (hit) {
      setActiveId(id);
      await invoke('discord_set_account', { account: hit.name }).catch(() => {});
    }
    return hit || null;
  };
  api.auth.onStatus = () => () => {};

  api.system.totalMemoryMb = () => invoke('get_max_memory').then((kb) => Math.round(Number(kb || 0) / 1024));
  const UI_PREFS_KEY = 'winmoding.uiPrefs';
  const uiPrefKeys = new Set(['maxMemoryMb', 'memoryMax', 'javaPath', 'discordRpc', 'screenshotKey']);
  const readUiPrefs = () => {
    try { return JSON.parse(localStorage.getItem(UI_PREFS_KEY) || '{}') || {}; } catch { return {}; }
  };
  const saveUiPrefs = (patch) => {
    try {
      const cur = readUiPrefs();
      for (const [k, v] of Object.entries(patch || {})) {
        if (!uiPrefKeys.has(k)) cur[k] = v;
      }
      localStorage.setItem(UI_PREFS_KEY, JSON.stringify(cur));
    } catch {}
  };
  api.settings.get = async () => {
    const s = await invoke('get_launcher_settings');
    const javaPath = Object.values(s?.javaPaths || {})[0];
    return {
      theme: 'winmoding',
      accentColor: 'green',
      interfaceStyle: 'liquid',
      animations: true,
      homeLayoutChosen: false,
      homeLayout: 'library',
      glassOpacity: 50,
      glassBlur: 50,
      bgDim: 50,
      bgBlur: 0,
      uiScale: 100,
      density: 'normal',
      language: 'ru',
      keybindings: {},
      pinned: [],
      folders: [],
      sections: [],
      autoUpdates: false,
      telemetry: false,
      ...readUiPrefs(),
      maxMemoryMb: Number(s?.memoryMax || 4096),
      javaPath: typeof javaPath === 'string' ? javaPath : javaPath?.path || null,
      discordRpc: s?.discordRpc !== false,
      screenshotKey: s?.screenshotKey || 'F2',
    };
  };
  api.settings.set = async (patch) => {
    const p = patch && patch.key && patch.value !== undefined ? { [patch.key]: patch.value } : (patch || {});
    saveUiPrefs(p);
    const s = await invoke('get_launcher_settings');
    if (p.maxMemoryMb || p.memoryMax) s.memoryMax = Number(p.maxMemoryMb || p.memoryMax);
    if (p.discordRpc !== undefined) s.discordRpc = !!p.discordRpc;
    if (p.screenshotKey) s.screenshotKey = String(p.screenshotKey);
    await invoke('set_launcher_settings', { settings: s });
    return { ok: true };
  };

  let cachedInstances = [];
  const mapInstance = async (r) => {
    let icon = null;
    try {
      const full = await invoke('instance_full_path', { id: r.id });
      icon = await dataUrlFrom(full + '\\icon.png');
    } catch {}
    return {
      id: r.id,
      name: r.name,
      loader: String(r.loader || 'vanilla').toLowerCase(),
      mcVersion: r.gameVersion,
      loaderVersion: r.loaderVersion || null,
      javaMajor: r.javaMajor || null,
      icon,
      iconLayers: null,
      lastPlayed: 0,
      playtime: 0,
      createdAt: (r.createdUnix || 0) * 1000,
      modCount: 0,
      sizeMb: 0,
      isPinned: false,
      folderId: null,
      sectionId: null,
    };
  };
  api.instances.list = async () => {
    cachedInstances = (await invoke('list_instances')) || [];
    return Promise.all(cachedInstances.map(mapInstance));
  };
  const watchedGames = new Set();
  const watchGame = (id) => {
    const key = String(id);
    if (watchedGames.has(key)) return;
    watchedGames.add(key);
    const tick = async () => {
      if (!watchedGames.has(key)) return;
      let running = false;
      try { running = await invoke('instance_is_running', { id: key }); } catch {
        // An IPC hiccup is not the end of the game: keep polling so a live
        // session is never closed while the process is still running.
        if (watchedGames.has(key)) setTimeout(tick, 2500);
        return;
      }
      if (!watchedGames.has(key)) return;
      if (running) { setTimeout(tick, 2500); return; }
      watchedGames.delete(key);
      reportedExits.add(key);
      emit('instances.onExit', { instanceId: key, code: 0 });
      if (window.__wmFinishSession) window.__wmFinishSession(key);
    };
    setTimeout(tick, 2500);
  };
  api.instances.launch = async (id, opts) => {
    const key = String(id);
    emit('instances.onProgress', { instanceId: key, stage: 'preparing' });
    const account = await api.auth.getAccount();
    const accountId = account?.id || (await loadAccounts())[0]?.id;
    if (!accountId) {
      emit('instances.onProgress', { instanceId: key, stage: 'error', error: 'Нет аккаунта' });
      return { ok: false, error: 'Нет аккаунта — добавьте его в настройках' };
    }
    try {
      await invoke('launch_game', {
        instanceId: key,
        accountId,
        xmxMb: null,
        server: opts?.server || null,
      });
      emit('instances.onProgress', { instanceId: key, stage: 'running' });
      watchGame(key);
      return { ok: true };
    } catch (e) {
      const message = e && typeof e === 'object' && e.message ? String(e.message) : String(e);
      emit('instances.onProgress', { instanceId: key, stage: 'error', error: message });
      return { ok: false, error: message };
    }
  };
  api.instances.stop = async (id) => {
    const key = String(id);
    await invoke('stop_game', { instanceId: key });
    watchedGames.delete(key);
    emit('instances.onExit', { instanceId: key, signal: 'stopped' });
    return { ok: true };
  };
  api.instances.openFolder = async (id) => {
    const full = await invoke('instance_full_path', { id: String(id) });
    await invoke('open_external', { url: full });
    return { ok: true };
  };
  api.instances.runningIds = async () => {
    const ids = cachedInstances.length ? cachedInstances : ((await invoke('list_instances')) || []);
    const set = new Set();
    for (const r of ids) {
      const running = await invoke('instance_is_running', { id: r.id }).catch(() => false);
      if (running) set.add(r.id);
    }
    return set;
  };
  api.instances.runningStartTimes = () => Promise.resolve({});
  api.instances.runningAccounts = () => Promise.resolve([]);
  api.instances.stopLaunch = () => Promise.resolve(false);
  api.instances.getLastCrash = () => Promise.resolve(null);
  api.instances.rename = async (id, name) => {
    const r = await invoke('update_instance', { id: String(id), patch: { name: String(name) } });
    return { ok: true, instance: r };
  };
  api.instances.delete = async (id) => {
    await invoke('delete_instance', { id: String(id) });
    return { ok: true };
  };
  api.instances.create = async (req) => {
    const record = await invoke('create_instance', {
      request: {
        name: String(req?.name || 'New instance'),
        gameVersion: String(req?.mcVersion || req?.gameVersion || '1.21.11'),
        loader: String(req?.loader || 'vanilla'),
        loaderVersion: req?.loaderVersion || null,
        skipInstall: true,
      },
    });
    return { ok: true, instance: await mapInstance(record) };
  };
  api.instances.updateMemory = async () => ({ ok: true });
  api.instances.updateJava = async () => ({ ok: true });

  api.content.list = async (id) => {
    const items = (await invoke('list_installed_content', { instanceId: String(id) })) || [];
    return {
      ok: true,
      items: items.map((x) => {
        const displayName = String(x.fileName || '')
          .replace(/\.(jar|zip|litemod)(\.disabled)?$/i, '')
          .replace(/[-_+]+/g, ' ');
        return {
          id: x.fileName,
          kind: x.folder === 'mods' ? 'mod' : String(x.folder || '').replace(/s$/, ''),
          filename: x.fileName,
          displayName,
          enabled: !String(x.fileName).toLowerCase().endsWith('.disabled'),
          resolved: {
            projectId: x.projectId || null,
            versionId: x.versionId || null,
            source: x.source,
            platform: String(x.source || '').toLowerCase().includes('curse') ? 'curseforge' : 'modrinth',
            title: displayName,
            icon: x.iconUrl && String(x.iconUrl).startsWith('data:') ? x.iconUrl : null,
            iconUrl: x.iconUrl && String(x.iconUrl).startsWith('data:') ? x.iconUrl : null,
          },
          iconUrl: x.iconUrl && String(x.iconUrl).startsWith('data:') ? x.iconUrl : null,
          path: `${x.folder}/${x.fileName}`,
        };
      }),
    };
  };
  api.content.toggle = async (id, filename) => {
    const items = (await invoke('list_installed_content', { instanceId: String(id) })) || [];
    const clean = String(filename || '').replace(/\.disabled$/i, '');
    const hit = items.find((x) => String(x.fileName).replace(/\.disabled$/i, '') === clean);
    const p = hit ? `${hit.folder}/${hit.fileName}` : `mods/${filename}`;
    await invoke('toggle_disable_content', { instanceId: String(id), projectPath: p });
    return { ok: true };
  };
  api.content.delete = async (id, filename) => {
    const items = (await invoke('list_installed_content', { instanceId: String(id) })) || [];
    const hit = items.find((x) => x.fileName === filename);
    if (hit) await invoke('remove_content', { instanceId: String(id), projectPath: `${hit.folder}/${hit.fileName}` });
    return { ok: true };
  };

  const mapHit = (m) => ({
    project_id: m.id,
    slug: m.slug || m.id,
    title: m.name,
    description: m.summary || '',
    icon_url: m.iconUrl ? (String(m.iconUrl).startsWith('data:') ? m.iconUrl : cfs(m.iconUrl)) : null,
    downloads: m.downloads || 0,
    likes: m.follows || 0,
    date_modified: m.dateModified || null,
    author: m.author || '',
    project_type: 'mod',
    source: String(m.source || 'modrinth').toLowerCase().includes('curse') ? 'curseforge' : 'modrinth',
    game_versions: m.supportedGameVersions || [],
    loaders: m.supportedLoaders || [],
  });
  const searchCatalog = async (opts, source) => {
    try {
      const page = await invoke('search_catalog', {
        query: {
          text: String(opts?.query || opts?.search || ''),
          projectType: opts?.projectType || opts?.type || 'mod',
          gameVersion: opts?.gameVersion || null,
          loader: Array.isArray(opts?.loaders) ? opts.loaders[0] : opts?.loader || null,
          limit: Math.min(100, Number(opts?.pageSize || opts?.limit || 20)),
          offset: Number(opts?.index ?? opts?.offset ?? 0),
          source,
          showBoth: source === 'both',
          index: opts?.sort || 'relevance',
        },
      });
      const hits = (page?.items || []).map(mapHit);
      return { ok: true, hits, total_hits: Number(page?.totalHits || hits.length), total: Number(page?.totalHits || hits.length) };
    } catch (e) {
      return { ok: false, hits: [], total_hits: 0, error: String(e) };
    }
  };
  api.modrinth.search = (opts) => searchCatalog(opts, 'modrinth');
  api.curseforge.search = (opts) => searchCatalog(opts, 'curseforge');
  api.modrinth.getModDetails = async (id) => ({ ok: true, project: await invoke('get_catalog_project', { id: String(id) }).catch(() => null) });
  api.curseforge.getModDetails = async (id) => ({ ok: true, project: await invoke('get_catalog_project', { id: String(id) }).catch(() => null) });

  api.java.list = async () => (await invoke('detect_java')).map((j) => ({ path: j.path, major: j.major, version: j.versionLine }));
  api.java.check = async (p) => {
    try {
      const list = (await invoke('detect_java')) || [];
      const wanted = String(p || '').trim().toLowerCase();
      const hit = (wanted && list.find((j) => String(j.path || '').toLowerCase() === wanted))
        || (wanted && list.find((j) => String(j.path || '').toLowerCase().includes(wanted)))
        || list[0];
      if (!hit) return { ok: false, path: p, error: 'Java не найдена' };
      const raw = String(hit.versionLine || '');
      const quoted = raw.match(/"([^"]+)"/) || raw.match(/version\s+(\S+)/i);
      const version = quoted ? quoted[1] : (raw || (hit.major ? String(hit.major) : ''));
      return { ok: true, path: hit.path || p, major: hit.major, version, versionLine: raw };
    } catch (e) {
      return { ok: false, path: p, error: String(e) };
    }
  };
  api.mc.versionManifest = async () => {
    const versions = (await invoke('list_game_versions')) || [];
    return { latest: { release: versions[0]?.id || '1.21.11', snapshot: versions[0]?.id || '1.21.11' }, versions };
  };
  api.mc.fabricLoaders = () => Promise.resolve([]);
  api.mc.quiltLoaders = () => Promise.resolve([]);
  api.mc.forgeLoaders = () => Promise.resolve([]);
  api.mc.neoforgeLoaders = () => Promise.resolve([]);

  let shotIndex = [];
  api.screenshots.list = async () => {
    shotIndex = (await invoke('list_screenshots')) || [];
    return {
      ok: true,
      items: shotIndex.map((s) => ({
        instanceId: s.instanceId,
        instanceName: s.instanceName,
        filename: s.fileName,
        mtime: Number(s.modified || 0) * 1000,
        size: s.size || 0,
        path: s.path,
        kind: s.kind || 'image',
        posterPath: s.posterPath || null,
        url: cfs(s.path),
      })),
    };
  };
  const findShot = (instanceId, filename) =>
    shotIndex.find((x) => x.instanceId === instanceId && x.fileName === filename);
  const dataUrlBytes = (url) => (url ? { ok: true, bytes: b64ToBytes(url) } : { ok: false, error: 'Не удалось прочитать файл' });
  const shotBytes = async (instanceId, filename) => {
    const s = findShot(instanceId, filename);
    if (!s) return { ok: false, error: 'Файл не найден' };
    if (s.kind === 'video') {
      // Videos are played from their asset URL in the lightbox; cards use the sibling poster JPEG.
      return { ok: false, error: 'Видео не имеет миниатюры' };
    }
    return dataUrlBytes(await dataUrlFrom(s.path));
  };
  api.screenshots.thumbnail = (instanceId, filename) => {
    const s = findShot(instanceId, filename);
    if (!s) return Promise.resolve({ ok: false, error: 'Файл не найден' });
    if (s.kind === 'video') {
      return s.posterPath ? dataUrlFrom(s.posterPath).then(dataUrlBytes) : Promise.resolve({ ok: false, error: 'Нет миниатюры' });
    }
    return dataUrlFrom(s.path).then(dataUrlBytes);
  };
  api.screenshots.full = shotBytes;
  api.screenshots.original = shotBytes;
  api.screenshots.save = async (instanceId, filename) => {
    const s = findShot(instanceId, filename);
    if (!s) return { ok: false };
    await invoke('open_external', { url: s.path }).catch(() => {});
    return { ok: true };
  };
  api.screenshots.copy = async (instanceId, filename) => {
    const s = findShot(instanceId, filename);
    if (!s) return { ok: false };
    if (s.kind === 'video') {
      try {
        await navigator.clipboard.writeText(s.path);
        return { ok: true };
      } catch { return { ok: false, error: 'Clipboard unavailable' }; }
    }
    const res = await shotBytes(instanceId, filename);
    if (!res.ok) return res;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([res.bytes], { type: 'image/png' }) })]);
      return { ok: true };
    } catch { return { ok: false, error: 'Clipboard unavailable' }; }
  };
  api.screenshots.delete = async (instanceId, filename) => {
    const s = findShot(instanceId, filename);
    if (!s) return { ok: false };
    await invoke('delete_screenshot', { path: s.path });
    return { ok: true };
  };
  api.screenshots.reveal = async (instanceId, filename) => {
    const s = findShot(instanceId, filename);
    if (!s) return { ok: false, error: 'Файл не найден' };
    try {
      await invoke('reveal_screenshot', { path: s.path });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: String(e?.message || e) };
    }
  };

  api.skins.list = async () => {
    const list = (await invoke('list_skins')) || [];
    const root = await invoke('app_directory').catch(() => '');
    return Promise.all(list.map(async (s) => {
      const path = String(root || '').replace(/\\$/, '') + '\\textures\\skins\\' + s.file;
      const dataUrl = await dataUrlFrom(path);
      return { id: s.name, name: s.name, variant: s.slim ? 'SLIM' : 'CLASSIC', dataUrl, file: s.file };
    }));
  };
  api.skins.listCapes = () => Promise.resolve({ ok: true, capes: [] });
  api.skins.onChanged = () => () => {};

  api.stats.get = () => Promise.resolve({ ok: true, totalTime: 0, sessions: 0, activeDays: 0, days: [], instances: [] });
  api.folders.list = () => Promise.resolve([]);
  api.sections.list = () => Promise.resolve([]);
  api.recents.worlds = () => Promise.resolve([]);
  api.recents.servers = () => Promise.resolve([]);
  api.premium.status = () => Promise.resolve({ active: false });
  api.updater.check = () => Promise.resolve({ available: false });
  api.translate.texts = () => Promise.resolve({});
  api.appearance.getBackground = () => Promise.resolve(null);
  api.files.list = () => Promise.resolve({ ok: true, entries: [] });
  api.instances.getLiveLog = () => Promise.resolve([]);
  api.instances.getSize = (id) => invoke('wm_instance_size', { id: String(id || '') }).catch(() => ({ ok: true, bytes: 0, total: 0, mods: 0, modsDisabled: 0 }));
  api.appearance.getSceneBackground = () => Promise.resolve(null);


  // ---------- WinModing native improvements ----------
  const findActive = (list) => list.find((a) => a.isMain) || list[0] || null;
  const wmMeta = (r) => ({
    lastPlayed: Number(r?.lastPlayed || 0),
    totalPlaytimeMs: Number(r?.totalPlaytimeMs || 0),
    playtime: Math.floor(Number(r?.totalPlaytimeMs || 0) / 1000),
    pinned: !!r?.pinned,
    isPinned: !!r?.pinned,
    folderId: r?.folderId || null,
    sectionId: r?.sectionId || null,
  });

  // Remote images that fail in WebView (ForgeCDN / CDN blocks) are retried through the Rust media proxy.
  const mediaProxyMemo = new Map();
  const mediaProxy = (url) => {
    const raw = String(url || '').trim();
    if (!/^https?:\/\//i.test(raw)) return Promise.resolve(raw);
    if (/asset\.localhost|tauri\.localhost|^https?:\/\/localhost/i.test(raw)) return Promise.resolve(raw);
    const secure = raw.replace(/^http:/i, 'https:');
    let pending = mediaProxyMemo.get(secure);
    if (!pending) {
      pending = invoke('proxy_media', { url: secure })
        .then((res) => (res && String(res).startsWith('data:') ? String(res) : ''))
        .catch(() => '');
      mediaProxyMemo.set(secure, pending);
      pending.then((value) => { if (!value) mediaProxyMemo.delete(secure); }).catch(() => mediaProxyMemo.delete(secure));
    }
    return pending.then((value) => value || raw);
  };
  api.media = api.media || {};
  api.media.proxy = mediaProxy;
  window.addEventListener('error', (event) => {
    const target = event.target;
    if (!target || target.tagName !== 'IMG') return;
    const raw = target.getAttribute('src') || '';
    if (!/^https?:\/\//i.test(raw) || /asset\.localhost|tauri\.localhost|^https?:\/\/localhost/i.test(raw)) return;
    mediaProxy(raw).then((next) => {
      if (next && next !== raw && target.getAttribute('src') === raw) target.src = next;
    }).catch(() => {});
  }, true);
  api.auth.listAccounts = async () => {
    const accounts = await loadAccounts();
    return { accounts, activeAccountId: (accounts.find((a) => a.isMain) || accounts[0] || {}).id || null };
  };
  api.auth.getAccount = async () => findActive(await loadAccounts());
  api.auth.login = async () => {
    const a = await invoke('login_msa');
    setActiveId(a?.id);
    await invoke('discord_set_account', { account: a?.username || null }).catch(() => {});
    return { ...mapAccount(a, true), ok: true, account: mapAccount(a, true) };
  };
  api.auth.loginOffline = async (nameOrObj) => {
    const name = typeof nameOrObj === 'string' ? nameOrObj : nameOrObj?.name || nameOrObj?.nick;
    try {
      const a = await invoke('login_offline', { username: String(name || '') });
      setActiveId(a?.id);
      await invoke('discord_set_account', { account: a?.username || null }).catch(() => {});
      return { ...mapAccount(a, true), ok: true, account: mapAccount(a, true) };
    } catch (e) {
      return { ok: false, error: e?.message || String(e) };
    }
  };
  api.auth.loginEly = async (username, password) => {
    try {
      const a = await invoke('login_ely', { username: String(username || ''), password: String(password || '') });
      setActiveId(a?.id);
      await invoke('discord_set_account', { account: a?.username || null }).catch(() => {});
      return { ...mapAccount(a, true), ok: true, account: mapAccount(a, true) };
    } catch (e) {
      return { ok: false, error: e?.message || String(e) };
    }
  };
  api.auth.logout = async (id) => {
    const targetId = id || activeId();
    try { if (targetId) await invoke('remove_account', { id: String(targetId) }); } catch {}
    if (activeId() === targetId) setActiveId(null);
    const rest = await loadAccounts().catch(() => []);
    const next = rest.find((a) => a.isMain) || rest[0] || null;
    if (next) {
      setActiveId(next.id);
      await invoke('discord_set_account', { account: next.username || null }).catch(() => {});
    }
    return { ok: true, activeAccountId: next?.id || null };
  };
  api.auth.switchAccount = async (id) => {
    const list = await loadAccounts();
    const hit = list.find((a) => a.id === id);
    if (!hit) return { ok: false, error: 'Аккаунт не найден' };
    setActiveId(id);
    await invoke('discord_set_account', { account: hit.username || null }).catch(() => {});
    return { ok: true, account: hit, activeAccountId: id };
  };
  // Icon gallery (user-added icons under the launcher folder) for the icon builders.
  const galleryPresets = async () => {
    const list = await invoke('list_icon_gallery').catch(() => []);
    return (list || []).map((g) => ({ id: g.path, category: 'background', dataUrl: g.dataUrl }));
  };
  api.instances.iconPresets = galleryPresets;
  api.folders.iconPresets = galleryPresets;
  const pickDraftIcon = async () => {
    try {
      const picked = await pickPath({ directory: false, multiple: false, filters: ['png', 'jpg', 'jpeg', 'webp', 'gif'] });
      if (!picked) return { ok: false, canceled: true };
      const path = Array.isArray(picked) ? picked[0] : picked;
      const dataUrl = await invoke('read_image_data_url', { path: String(path) });
      // icon.png is always served as image/png, so normalise the picked file (JPEG/WebP/GIF, huge photo) into a small square PNG right away.
      const icon = await asPngDataUrl(dataUrl);
      return { ok: true, icon, token: icon };
    } catch (e) { return { ok: false, error: friendlyIconError(e) }; }
  };
  api.instances.pickDraftIcon = pickDraftIcon;
  api.folders.pickDraftIcon = pickDraftIcon;
  api.instances.create = async (req) => {
    let iconPath = null;
    const token = req?.iconToken;
    if (typeof token === 'string' && token.startsWith('data:image')) {
      iconPath = await asPngDataUrl(token);
    }
    const record = await invoke('create_instance', {
      request: {
        name: String(req?.name || 'New instance'),
        gameVersion: String(req?.mcVersion || req?.gameVersion || '1.21.11'),
        loader: String(req?.loader || 'vanilla'),
        loaderVersion: req?.loaderVersion || null,
        skipInstall: true,
        iconPath,
      },
    });
    const rows = (await invoke('wm_overview')) || [];
    const row = rows.find((r) => r.id === record.id) || {};
    return {
      id: record.id, name: record.name, loader: String(record.loader || 'vanilla').toLowerCase(),
      mcVersion: record.gameVersion, loaderVersion: record.loaderVersion || null, javaMajor: null,
      icon: row.icon || null, iconLayers: null, ...wmMeta(row), createdAt: 0,
      modCount: 0, sizeMb: 0,
    };
  };

  api.instances.rename = async (id, name) => {
    try {
      const rec = await invoke('update_instance', { id: String(id), patch: { name: String(name) } });
      const rows = (await invoke('wm_overview')) || [];
      const row = rows.find((r) => r.id === rec.id) || {};
      return {
        ok: true,
        instance: {
          id: rec.id, name: rec.name, loader: String(rec.loader || 'vanilla').toLowerCase(),
          mcVersion: rec.gameVersion, loaderVersion: rec.loaderVersion || null, javaMajor: null,
          icon: row.icon || null, iconLayers: null, ...wmMeta(row), createdAt: 0,
          modCount: 0, sizeMb: 0,
        },
      };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };

  const mappedInstance = (id, extra = {}) => async () => {
    const rows = (await invoke('wm_overview')) || [];
    const row = rows.find((r) => r.id === id) || {};
    const opts = await invoke('instance_options', { id }).catch(() => ({}));
    const mem = opts?.memory || {};
    return {
      id, name: row.name || '', loader: String(row.loader || 'vanilla').toLowerCase(), mcVersion: row.gameVersion || '',
      loaderVersion: row.loaderVersion || null, icon: row.icon || null, iconLayers: null,
      javaMajor: null, ...wmMeta(row), createdAt: 0, modCount: 0, sizeMb: 0,
      maxMemoryMb: Number(mem.maximum || mem.max || 0) || undefined,
      minMemoryMb: Number(mem.minimum || mem.min || 0) || undefined,
      javaPath: opts?.javaPath || '',
      javaArgs: Array.isArray(opts?.extraLaunchArgs) ? opts.extraLaunchArgs.join(' ') : '',
      ...extra,
    };
  };
  api.instances.updateMemory = async (id, values) => {
    try {
      // An empty object clears the per-build override in Rust (both values null/empty).
      const memory = {};
      if (values?.minMemoryMb !== null && values?.minMemoryMb !== undefined && values?.minMemoryMb !== '') memory.minimum = Number(values.minMemoryMb);
      if (values?.maxMemoryMb !== null && values?.maxMemoryMb !== undefined && values?.maxMemoryMb !== '') memory.maximum = Number(values.maxMemoryMb);
      await invoke('update_instance', { id: String(id), patch: { memory } });
      return { ok: true, instance: await mappedInstance(String(id))() };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.instances.updateJava = async (id, values) => {
    try {
      const args = splitArgsText(values?.javaArgs);
      await invoke('update_instance', { id: String(id), patch: { javaPath: String(values?.javaPath || ''), extraLaunchArgs: args } });
      return { ok: true, instance: await mappedInstance(String(id), { javaPath: String(values?.javaPath || ''), javaArgs: args.join(' ') })() };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.instances.updateInstall = async (id, values) => {
    try {
      await invoke('update_instance', { id: String(id), patch: { gameVersion: String(values?.mcVersion || ''), loader: String(values?.loader || 'vanilla'), loaderVersion: values?.loaderVersion || null } });
      return { ok: true, instance: await mappedInstance(String(id))() };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.instances.setPinned = async (id, pinned) => {
    try {
      await invoke('wm_set_instance_meta', { id: String(id), key: 'pinned', value: !!pinned });
      return { ok: true, instance: await mappedInstance(String(id))() };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.instances.setFolder = async (id, folderId) => {
    try {
      await invoke('wm_set_instance_meta', { id: String(id), key: 'folderId', value: folderId ? String(folderId) : null });
      return { ok: true, instance: await mappedInstance(String(id))() };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.instances.setSection = async (id, sectionId) => {
    try {
      await invoke('wm_set_instance_meta', { id: String(id), key: 'sectionId', value: sectionId ? String(sectionId) : null });
      return { ok: true, instance: await mappedInstance(String(id))() };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };

  // Custom library sections (named groups) also survive restarts.
  const SECTIONS_KEY = 'winmoding.sections.v1';
  const readSections = () => { try { const v = JSON.parse(localStorage.getItem(SECTIONS_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const writeSections = (list) => { try { localStorage.setItem(SECTIONS_KEY, JSON.stringify(list)); } catch {} };
  api.sections.list = async () => readSections();
  api.sections.create = async (name) => {
    const list = readSections();
    const section = { id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: String(name || 'Раздел') };
    list.push(section); writeSections(list);
    return { ok: true, section };
  };
  api.sections.rename = async (id, name) => {
    const list = readSections();
    const hit = list.find((s) => s.id === id);
    if (!hit) return { ok: false, error: 'Раздел не найден' };
    hit.name = String(name || hit.name); writeSections(list);
    return { ok: true, section: hit };
  };
  api.sections.reorder = async (ids) => {
    const byId = new Map(readSections().map((s) => [s.id, s]));
    const ordered = (Array.isArray(ids) ? ids : []).map((id) => byId.get(id)).filter(Boolean);
    for (const s of byId.values()) if (!ordered.includes(s)) ordered.push(s);
    writeSections(ordered);
    return { ok: true, sections: ordered };
  };
  api.sections.delete = async (id) => {
    writeSections(readSections().filter((s) => s.id !== id));
    const folders = readFolders();
    let changed = false;
    for (const f of folders) if (f.sectionId === id) { delete f.sectionId; changed = true; }
    if (changed) writeFolders(folders);
    const rows = (await invoke('wm_overview')) || [];
    for (const row of rows.filter((r) => r.sectionId === id)) {
      await invoke('wm_set_instance_meta', { id: String(row.id), key: 'sectionId', value: null }).catch(() => {});
    }
    return { ok: true };
  };

  // Folders live next to the launcher prefs (remembered between restarts).
  const FOLDERS_KEY = 'winmoding.folders.v1';
  const readFolders = () => { try { const v = JSON.parse(localStorage.getItem(FOLDERS_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const writeFolders = (list) => { try { localStorage.setItem(FOLDERS_KEY, JSON.stringify(list)); } catch {} };
  const folderShape = (f) => ({
    id: f.id, name: String(f.name || 'Папка'), icon: f.icon || null, iconLayers: f.iconLayers || null,
    pinned: !!f.pinned, sectionId: f.sectionId || null,
  });
  const newFolderId = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  api.folders.list = async () => readFolders().map(folderShape);
  api.folders.create = async (name, appearance) => {
    const list = readFolders();
    const folder = folderShape({
      id: newFolderId(), name: String(name || 'Новая папка'),
      icon: appearance?.iconToken || appearance?.icon || null, iconLayers: appearance?.iconLayers || null,
    });
    list.push(folder); writeFolders(list);
    return { ok: true, folder, instances: [] };
  };
  api.folders.rename = async (id, name) => {
    const list = readFolders();
    const hit = list.find((f) => f.id === id);
    if (!hit) return { ok: false, error: 'Папка не найдена' };
    hit.name = String(name || hit.name); writeFolders(list);
    return { ok: true, folder: folderShape(hit) };
  };
  api.folders.delete = async (id) => {
    writeFolders(readFolders().filter((f) => f.id !== id));
    const rows = (await invoke('wm_overview')) || [];
    for (const row of rows.filter((r) => r.folderId === id)) {
      await invoke('wm_set_instance_meta', { id: String(row.id), key: 'folderId', value: null }).catch(() => {});
    }
    return { ok: true };
  };
  api.folders.setPinned = async (id, pinned) => {
    const list = readFolders();
    const hit = list.find((f) => f.id === id);
    if (!hit) return { ok: false, error: 'Папка не найдена' };
    hit.pinned = !!pinned; writeFolders(list);
    return { ok: true, folder: folderShape(hit) };
  };
  api.folders.setSection = async (id, sectionId) => {
    const list = readFolders();
    const hit = list.find((f) => f.id === id);
    if (!hit) return { ok: false, error: 'Папка не найдена' };
    if (sectionId) hit.sectionId = String(sectionId); else delete hit.sectionId;
    writeFolders(list);
    return { ok: true, folder: folderShape(hit) };
  };
  api.folders.setIcon = async (id) => {
    try {
      const picked = await pickPath({ directory: false, multiple: false, filters: ['png', 'jpg', 'jpeg', 'webp', 'gif'] });
      if (!picked) return { ok: false, canceled: true };
      const path = Array.isArray(picked) ? picked[0] : picked;
      const icon = await invoke('read_image_data_url', { path: String(path) });
      const list = readFolders();
      const hit = list.find((f) => f.id === id);
      if (!hit) return { ok: false, error: 'Папка не найдена' };
      hit.icon = icon; delete hit.iconLayers; writeFolders(list);
      return { ok: true, folder: folderShape(hit) };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.folders.setIconData = async (id, dataUrl) => {
    try {
      const list = readFolders();
      const hit = list.find((f) => f.id === id);
      if (!hit) return { ok: false, error: 'Папка не найдена' };
      const raw = String(dataUrl || '');
      if (!raw.startsWith('data:image')) return { ok: false, error: 'Некорректная иконка' };
      hit.icon = raw;
      delete hit.iconLayers;
      writeFolders(list);
      return { ok: true, folder: folderShape(hit) };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.folders.setIconPreset = async (id, layers) => {
    try {
      const list = readFolders();
      const hit = list.find((f) => f.id === id);
      if (!hit) return { ok: false, error: 'Папка не найдена' };
      hit.iconLayers = layers && layers.backgroundId ? layers : null;
      if (layers?.backgroundId) {
        const gallery = (await invoke('list_icon_gallery').catch(() => [])) || [];
        const found = gallery.find((g) => g.path === layers.backgroundId);
        if (found?.dataUrl) hit.icon = found.dataUrl;
      }
      writeFolders(list);
      return { ok: true, folder: folderShape(hit) };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.instances.mergeIntoFolder = async (idA, idB, name, appearance) => {
    const created = await api.folders.create(name, appearance);
    if (!created.ok) return created;
    const a = await api.instances.setFolder(idA, created.folder.id);
    const b = await api.instances.setFolder(idB, created.folder.id);
    if (!a.ok || !b.ok) return { ok: false, error: a.error || b.error || 'Не удалось перенести сборки' };
    return { ok: true, folder: created.folder, instances: [a.instance, b.instance] };
  };
  api.instances.pickPack = async () => {
    try {
      const picked = await pickPath({ directory: false, multiple: false, filters: ['mrpack', 'zip'] });
      if (!picked) return { ok: false, canceled: true };
      const filePath = Array.isArray(picked) ? picked[0] : picked;
      return { ok: true, filePath: String(filePath), title: String(filePath).split(/[\\/]/).pop().replace(/\.(mrpack|zip)$/i, '') };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.instances.importPackFile = async (filePath) => {
    try {
      const rec = await invoke('install_modpack_file', { path: String(filePath) });
      return { ok: true, instance: await mappedInstance(rec.id)() };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  // Always hand Rust a real PNG data URL: JPEG/WebP/GIF bytes saved into icon.png
  // would later be served as image/png and fail to render.
  const asPngDataUrl = async (dataUrl) => {
    const src = String(dataUrl || '');
    if (!src.startsWith('data:image/') || src.startsWith('data:image/png')) return src;
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('image decode failed'));
        image.src = src;
      });
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      const side = Math.min(img.naturalWidth || size, img.naturalHeight || size);
      const sx = ((img.naturalWidth || side) - side) / 2;
      const sy = ((img.naturalHeight || side) - side) / 2;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
      return canvas.toDataURL('image/png');
    } catch { return src; }
  };
  api.instances.setIcon = async (id) => {
    try {
      const picked = await pickPath({ directory: false, multiple: false, filters: ['png', 'jpg', 'jpeg', 'webp', 'gif'] });
      if (!picked) return { ok: false, canceled: true };
      const path = Array.isArray(picked) ? picked[0] : picked;
      const dataUrl = await invoke('read_image_data_url', { path: String(path) });
      await invoke('save_instance_icon_png', { id: String(id), dataUrl: await asPngDataUrl(dataUrl) });
      return { ok: true, instance: await mappedInstance(String(id))() };
    } catch (e) { return { ok: false, error: friendlyIconError(e) }; }
  };
  api.instances.setIconPreset = async (id, backgroundId) => {
    try {
      const gallery = await invoke('list_icon_gallery').catch(() => []);
      const hit = (gallery || []).find((g) => g.path === backgroundId);
      if (hit?.dataUrl) await invoke('save_instance_icon_png', { id: String(id), dataUrl: hit.dataUrl });
      return { ok: true, instance: await mappedInstance(String(id))() };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.instances.setIconData = async (id, dataUrl) => {
    try {
      const raw = String(dataUrl || '');
      if (!raw.startsWith('data:image')) return { ok: false, error: 'Некорректная иконка' };
      await invoke('save_instance_icon_png', { id: String(id), dataUrl: raw });
      return { ok: true, instance: await mappedInstance(String(id))() };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };

  // ---------- Statistics (local per Google / game account, cloud sync via kvdb.io) ----------
  const STATS_KEY = 'winmoding.stats.v1';
  const GOOGLE_KEY = 'winmoding.googleStats';
  const KVDB_BUCKET = 'JJhkwkTJFrvGwU5NyZ3hyj';
  const readStats = () => { try { const v = JSON.parse(localStorage.getItem(STATS_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const writeStats = (all) => { try { localStorage.setItem(STATS_KEY, JSON.stringify(all)); } catch {} };
  const accountKeyOf = (a) => String(a?.uuid || a?.id || a?.name || 'local').toLowerCase();
  const getGoogleAcc = () => { try { const v = JSON.parse(localStorage.getItem(GOOGLE_KEY) || 'null'); return v && v.email && v.hash ? v : null; } catch { return null; } };
  const setGoogleAcc = (acc) => { try { if (acc) localStorage.setItem(GOOGLE_KEY, JSON.stringify(acc)); else localStorage.removeItem(GOOGLE_KEY); } catch {} };
  const cloudUrl = (hash) => 'https://kvdb.io/' + KVDB_BUCKET + '/wm-stats-' + hash;
  async function sha256Hex(text) {
    try {
      const data = new TextEncoder().encode(String(text));
      const buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch {
      let h = 2166136261;
      for (let i = 0; i < String(text).length; i += 1) { h ^= String(text).charCodeAt(i); h = Math.imul(h, 16777619); }
      return (h >>> 0).toString(16);
    }
  }
  const sessionId = (s) => s.id || (String(s.instanceId) + ':' + String(s.start));
  const mergeSessions = (a, b) => {
    const m = new Map();
    for (const s of [...(a || []), ...(b || [])]) { if (!s) continue; const id = sessionId(s); m.set(id, { ...s, id }); }
    return [...m.values()].sort((x, y) => Number(y.start) - Number(x.start)).slice(-3000);
  };
  async function pushGoogleStats(hash, bucket) {
    const url = cloudUrl(hash);
    const body = JSON.stringify({ name: bucket.name, kind: bucket.kind, sessions: bucket.sessions || [] });
    try { await invoke('wm_cloud_put', { url, body }); return true; } catch { /* fallback to web fetch */ }
    try { const res = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body }); return res.ok; } catch { return false; }
  }
  async function pullGoogleStats(hash) {
    const url = cloudUrl(hash);
    try { const text = await invoke('wm_cloud_get', { url }); const data = JSON.parse(text); return Array.isArray(data?.sessions) ? data.sessions : []; } catch { /* fallback to web fetch */ }
    try { const res = await fetch(url, { cache: 'no-store' }); if (!res.ok) return []; const data = await res.json().catch(() => null); return Array.isArray(data?.sessions) ? data.sessions : []; } catch { return []; }
  }
  const OPEN_SESSIONS_KEY = 'winmoding.stats.open.v1';
  const readOpenSessions = () => { try { const v = JSON.parse(localStorage.getItem(OPEN_SESSIONS_KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
  const writeOpenSessions = (map) => { try { if (map && Object.keys(map).length) localStorage.setItem(OPEN_SESSIONS_KEY, JSON.stringify(map)); else localStorage.removeItem(OPEN_SESSIONS_KEY); } catch {} };
  const saveOpenSession = (cur) => { if (!cur) return; const map = readOpenSessions(); map[String(cur.instanceId)] = { start: cur.start, lastSeen: cur.lastSeen || cur.start, accountKey: cur.accountKey, accountName: cur.accountName, accountKind: cur.accountKind }; writeOpenSessions(map); };
  const dropOpenSession = (instanceId) => { const map = readOpenSessions(); if (map[String(instanceId)]) { delete map[String(instanceId)]; writeOpenSessions(map); } };
  const activeSessions = new Map();
  // Restore sessions that were open when the launcher closed, so the real start time survives a restart.
  for (const [openId, openRec] of Object.entries(readOpenSessions())) {
    if (!openRec) continue;
    const openStart = Number(openRec.start) || Date.now();
    activeSessions.set(String(openId), {
      instanceId: String(openId),
      start: openStart,
      lastSeen: Number(openRec.lastSeen) || openStart,
      accountKey: String(openRec.accountKey || 'local'),
      accountName: String(openRec.accountName || ''),
      accountKind: String(openRec.accountKind || 'offline'),
      adopted: true,
      restored: true,
    });
  }
  function startSession(instanceId, account, startAt = null, meta = null) {
    const key = String(instanceId);
    const existing = activeSessions.get(key);
    if (existing) {
      if (!meta) existing.adopted = false;
      return existing;
    }
    const g = getGoogleAcc();
    const now = Date.now();
    const rawStart = Number(startAt) || now;
    const start = Math.max(0, Math.min(rawStart, now));
    const cur = {
      instanceId: key,
      start,
      lastSeen: now,
      accountKey: g ? ('google:' + g.hash) : (meta?.accountKey || accountKeyOf(account)),
      accountName: g ? g.email : (meta?.accountName || account?.username || account?.name || ''),
      accountKind: g ? 'google' : (meta?.accountKind || account?.kind || 'offline'),
      adopted: !!meta,
    };
    activeSessions.set(key, cur);
    saveOpenSession(cur);
    return cur;
  }
  function touchSession(cur, now = Date.now()) {
    if (!cur || now - (Number(cur.lastSeen) || 0) < 5000) return;
    cur.lastSeen = now;
    saveOpenSession(cur);
  }
  function sessionLedgerTotalMs(instanceId) {
    const key = String(instanceId);
    let total = 0;
    const all = readStats();
    for (const bucket of Object.values(all)) {
      for (const s of bucket.sessions || []) {
        if (String(s.instanceId) === key) total += Math.max(0, Number(s.durationMs) || 0);
      }
    }
    return total;
  }
  function latestSessionEnd(instanceId) {
    const key = String(instanceId);
    let latest = 0;
    const all = readStats();
    for (const bucket of Object.values(all)) {
      for (const s of bucket.sessions || []) {
        if (String(s.instanceId) === key) latest = Math.max(latest, Number(s.end) || Number(s.start) || 0);
      }
    }
    return latest;
  }
  function pushBucketIfGoogle(accountKey, bucket) {
    if (String(accountKey).startsWith('google:')) {
      pushGoogleStats(String(accountKey).replace(/^google:/, ''), bucket).catch(() => {});
    }
  }
  async function syncInstancePlaytimeMeta(instanceId, totalMs) {
    try {
      await invoke('wm_set_instance_meta', { id: String(instanceId), key: 'setPlaytime', value: Math.max(0, Math.round((Number(totalMs) || 0) / 1000)) });
    } catch {}
  }
  // One-time repair for builds where Rust meta and session history were separate counters:
  // fold extra old meta time into the earliest session (or add a legacy session) so the
  // session ledger is the single source of truth for profile, "Всего в игре" and history.
  function reconcileInstanceLedger(instanceId, metaTotalMs, metaLastPlayedMs) {
    const key = String(instanceId);
    const metaMs = Math.max(0, Number(metaTotalMs) || 0);
    let total = sessionLedgerTotalMs(key);
    const diff = metaMs - total;
    if (Math.abs(diff) <= 5000) return total;
    const all = readStats();
    if (diff > 5000 && total <= 0) {
      // Older installs only had the Rust counter and no session history yet:
      // keep that time as one legacy record. Existing history is never rewritten.
      const end = Math.max(0, Number(metaLastPlayedMs) || 0) || Date.now();
      const start = Math.max(0, end - metaMs);
      const g = getGoogleAcc();
      const bucketKey = g ? ('google:' + g.hash) : 'local';
      const bucket = all[bucketKey] || { name: g ? g.email : 'Локальный', kind: g ? 'google' : 'offline', sessions: [] };
      const record = { id: 'legacy:' + key + ':' + end, instanceId: key, start, end, durationMs: metaMs, account: bucket.name || '' };
      bucket.sessions = mergeSessions(bucket.sessions || [], [record]);
      all[bucketKey] = bucket;
      writeStats(all);
      pushBucketIfGoogle(bucketKey, bucket);
      total = sessionLedgerTotalMs(key);
    }
    // The session ledger wins: Rust's counter can briefly get ahead of it when a
    // process exits while both the watcher and the bridge close the session. Never
    // stretch or move existing sessions to hide that difference.
    syncInstancePlaytimeMeta(key, total);
    return total;
  }
  function finishSession(instanceId, endAt = null) {
    const key = String(instanceId);
    const cur = activeSessions.get(key);
    if (!cur) return;
    activeSessions.delete(key);
    dropOpenSession(key);
    const now = Date.now();
    const end = Math.max(cur.start, Math.min(Number(endAt) || now, now));
    const durationMs = Math.max(0, end - cur.start);
    if (durationMs >= 1000) {
      const all = readStats();
      const bucket = all[cur.accountKey] || { name: cur.accountName, kind: cur.accountKind, sessions: [] };
      bucket.name = cur.accountName || bucket.name;
      bucket.kind = cur.accountKind || bucket.kind;
      const record = { id: String(cur.instanceId) + ':' + String(cur.start), instanceId: cur.instanceId, start: cur.start, end, durationMs, account: cur.accountName };
      bucket.sessions = mergeSessions(bucket.sessions || [], [record]);
      all[cur.accountKey] = bucket;
      writeStats(all);
      pushBucketIfGoogle(cur.accountKey, bucket);
    }
    // Mirror the session ledger total into Rust meta so every consumer agrees.
    syncInstancePlaytimeMeta(key, sessionLedgerTotalMs(key));
  }
  window.__wmFinishSession = finishSession;
  api.stats.get = async () => {
    const all = readStats();
    const sessions = [];
    for (const [key, bucket] of Object.entries(all)) {
      for (const s of bucket.sessions || []) sessions.push({ ...s, accountKey: key, accountName: bucket.name || '', accountKind: bucket.kind || '' });
    }
    const now = Date.now();
    const active = [];
    for (const [key, cur] of activeSessions) {
      if (!cur) continue;
      const live = {
        id: String(cur.instanceId) + ':' + String(cur.start),
        instanceId: cur.instanceId,
        start: cur.start,
        end: now,
        durationMs: Math.max(0, now - cur.start),
        account: cur.accountName || '',
        accountKey: cur.accountKey,
        accountName: cur.accountName || '',
        accountKind: cur.accountKind || '',
        active: true,
      };
      active.push(live);
      sessions.push(live);
    }
    sessions.sort((a, b) => b.start - a.start);
    return { ok: true, sessions, active, deleted: [], instances: [], accounts: Object.entries(all).map(([key, b]) => ({ key, name: b.name, kind: b.kind, sessions: (b.sessions || []).length })) };
  };
  api.stats.clearInstance = async (instanceId) => {
    const key = String(instanceId);
    const all = readStats();
    for (const bucket of Object.values(all)) bucket.sessions = (bucket.sessions || []).filter((s) => s.instanceId !== key);
    writeStats(all);
    const active = activeSessions.get(key);
    if (active) {
      active.start = Date.now();
      active.lastSeen = active.start;
      saveOpenSession(active);
    } else {
      dropOpenSession(key);
    }
    try {
      await invoke('wm_set_instance_meta', { id: key, key: 'resetPlaytime', value: null });
    } catch {}
    const g = getGoogleAcc();
    if (g) {
      const gkey = 'google:' + g.hash;
      const bucket = all[gkey] || { name: g.email, kind: 'google', sessions: [] };
      bucket.name = g.email; bucket.kind = 'google';
      all[gkey] = bucket;
      writeStats(all);
      await pushGoogleStats(g.hash, bucket).catch(() => {});
    }
    let instance = null;
    try { instance = await mappedInstance(String(instanceId))(); } catch {}
    return { ok: true, instance };
  };
  api.stats.resetAll = async () => {
    // Wipe every local bucket, the synced Google bucket and each build's playtime counters.
    // Callers must make sure no game is running, otherwise Rust would keep crediting its clock.
    const g = getGoogleAcc();
    const fresh = g ? { ['google:' + g.hash]: { name: g.email, kind: 'google', sessions: [] } } : {};
    writeStats(fresh);
    activeSessions.clear();
    writeOpenSessions({});
    if (g) await pushGoogleStats(g.hash, fresh['google:' + g.hash]).catch(() => {});
    const rows = (await invoke('list_instances').catch(() => [])) || [];
    for (const r of rows) {
      try { await invoke('wm_set_instance_meta', { id: String(r.id), key: 'resetPlaytime', value: null }); } catch {}
    }
    return { ok: true, instances: rows.length, google: !!g };
  };
  api.stats.getGoogle = async () => getGoogleAcc();
  api.stats.googleLogin = async (email, secret) => {
    const clean = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return { ok: false, error: 'Введите корректный Google-адрес (например, name@gmail.com)' };
    const secretText = String(secret || '').trim();
    const hash = await sha256Hex('winmoding:' + clean + (secretText ? ':secret:' + secretText : ''));
    const acc = { email: clean, hash, protected: !!secretText };
    setGoogleAcc(acc);
    const all = readStats();
    const gkey = 'google:' + hash;
    const remote = await pullGoogleStats(hash);
    const bucket = all[gkey] || { name: clean, kind: 'google', sessions: [] };
    bucket.name = clean; bucket.kind = 'google';
    bucket.sessions = mergeSessions(bucket.sessions || [], remote);
    all[gkey] = bucket;
    writeStats(all);
    await pushGoogleStats(hash, bucket);
    return { ok: true, account: acc, sessions: bucket.sessions.length, remote: remote.length };
  };
  api.stats.googleLogout = async () => { setGoogleAcc(null); return { ok: true }; };
  api.stats.sync = async () => {
    const g = getGoogleAcc();
    if (!g) return { ok: false, error: 'Сначала войдите по Google-почте' };
    const gkey = 'google:' + g.hash;
    const all = readStats();
    const bucket = all[gkey] || { name: g.email, kind: 'google', sessions: [] };
    const remote = await pullGoogleStats(g.hash);
    bucket.sessions = mergeSessions(bucket.sessions || [], remote);
    all[gkey] = bucket;
    writeStats(all);
    const pushed = await pushGoogleStats(g.hash, bucket);
    if (!pushed) return { ok: false, error: 'Не удалось отправить в облако (проверьте интернет)', sessions: bucket.sessions.length };
    return { ok: true, sessions: bucket.sessions.length, email: g.email, synced: true };
  };
  api.stats.getSync = async () => ({ account: getGoogleAcc() });
  api.stats.setSync = async () => ({ ok: true });

  // ---------- Catalog search / CurseForge ----------
  const mapProjectHit = (m) => {
    const src = String(m.source || '').toLowerCase();
    const platform = src.includes('curse') ? 'curseforge' : (src.includes('modrinth') ? 'modrinth' : src || 'modrinth');
    return {
      project_id: m.id, id: m.id, slug: m.slug || m.id, title: m.name, name: m.name,
      description: m.summary || '', summary: m.summary || '',
      icon_url: m.iconUrl ? cfs(m.iconUrl) : null,
      iconUrl: m.iconUrl ? cfs(m.iconUrl) : null,
      downloads: m.downloads || 0, likes: m.follows || 0, follows: m.follows || 0,
      date_modified: m.dateModified || null, author: m.author || '',
      project_type: m.projectType || 'mod', source: platform, platform,
      game_versions: m.supportedGameVersions || [], versions: m.supportedGameVersions || [],
      loaders: m.supportedLoaders || [], categories: m.categories || [], display_categories: m.categories || [],
      gallery: m.gallery || [], featured_gallery: m.featured_gallery || null,
      client_side: m.clientSide || 'unknown', server_side: m.serverSide || 'unknown',
    };
  };
  const wmSearchCatalog = async (opts, source) => {
    try {
      const page = await invoke('search_catalog', {
        query: {
          text: String(opts?.query || opts?.search || ''),
          projectType: opts?.projectType || opts?.type || 'mod',
          gameVersion: opts?.gameVersion || null,
          loader: Array.isArray(opts?.loaders) ? (opts.loaders[0] || null) : (opts?.loader || null),
          limit: Math.min(100, Number(opts?.pageSize || opts?.limit || 20)),
          offset: Number(opts?.index ?? opts?.offset ?? 0),
          source,
          showBoth: source === 'both',
          index: opts?.sort || (source === 'curseforge' ? (opts?.sortField ? ({ 6: 'downloads', 11: 'newest', 12: 'follows' }[Number(opts.sortField)] || 'relevance') : 'relevance') : 'relevance'),
          categories: opts?.categoryId ? [String(opts.categoryId)] : [],
        },
      });
      const rawHits = page?.items || [];
      const mapped = rawHits.map(mapProjectHit);
      const total = Number(page?.totalHits || mapped.length);
      return { ok: true, hits: mapped, results: mapped, total_hits: total, total, totalCount: total };
    } catch (e) {
      return { ok: false, hits: [], results: [], total_hits: 0, total: 0, totalCount: 0, error: e?.message || String(e) };
    }
  };
  api.modrinth.search = (opts) => wmSearchCatalog(opts, 'modrinth');
  api.curseforge.search = (opts) => wmSearchCatalog(opts, 'curseforge');
  api.modrinth.searchProjects = (opts) => wmSearchCatalog(Object.assign({}, opts, { projectType: opts?.projectType || 'modpack', source: 'modrinth' }), 'modrinth');

  const cfCategoriesCache = new Map();
  api.curseforge.getCategories = async (type) => {
    const classId = { mod: 6, modpack: 4471, resourcepack: 12, shader: 6552 }[type] || 6;
    if (cfCategoriesCache.has(classId)) return { ok: true, categories: cfCategoriesCache.get(classId) };
    try {
      const res = await invoke('catalog_get_json', { url: 'https://api.curseforge.com/v1/categories?gameId=432&classId=' + classId });
      const rows = res?.data || res || [];
      const cats = (Array.isArray(rows) ? rows : []).map((c) => ({ id: c.id, name: c.name, slug: c.slug || '', iconUrl: c.iconUrl || '', parent: c.parentCategoryId || null })).filter((c) => c.id && c.name);
      cfCategoriesCache.set(classId, cats);
      return { ok: true, categories: cats };
    } catch (e) { return { ok: false, categories: [], error: e?.message || String(e) }; }
  };

  const cfUnified = async (projectId) => {
    const raw = String(projectId || '');
    const id = /^cf-/i.test(raw) ? raw : ('cf-' + raw.replace(/^cf-/, ''));
    return invoke('get_catalog_project', { id });
  };
  api.curseforge.getModDetails = async (projectId) => {
    try {
      const p = await cfUnified(projectId);
      return {
        ok: true,
        mod: {
          id: p.id, title: p.title, name: p.title, description: p.description || p.body || '', icon_url: p.icon_url ? cfs(p.icon_url) : null,
          downloads: p.downloads || 0, likes: p.follows || 0, follows: p.follows || 0,
          categories: p.categories || [], screenshots: (p.gallery || []).map((g) => ({ thumb: g.thumbnail_url || g.url, url: g.raw_url || g.url, title: g.title || '', description: g.description || '' })),
          links: { source: p.source_url || null, issues: p.issues_url || null, wiki: p.wiki_url || null, website: p.source_url || null },
          published: p.published || null, updated: p.updated || null,
          game_versions: p.game_versions || [], loaders: p.loaders || [],
          authors: p.team ? [{ name: String(p.team) }] : [],
        },
      };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.curseforge.getMod = api.curseforge.getModDetails;
  api.curseforge.getDescription = async (projectId) => {
    try {
      const p = await cfUnified(projectId);
      const text = String(p.body || p.description || '');
      const html = text.split(/\n{2,}/).map((part) => '<p>' + part.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>') + '</p>').join('');
      return { ok: true, html };
    } catch { return { ok: true, html: '' }; }
  };
  api.curseforge.getModFiles = async (projectId) => {
    try {
      const raw = String(projectId || '').replace(/^cf-/i, '');
      const list = await invoke('list_project_versions', { id: 'cf-' + raw, source: 'curseforge', gameVersion: '', loader: '' });
      const files = (list || []).map((v) => ({
        id: v.id, displayName: v.name || v.version_number || '', fileName: v.files?.[0]?.filename || v.name || '',
        releaseType: v.version_type === 'beta' ? 2 : (v.version_type === 'alpha' ? 3 : 1), fileDate: v.date_published || null,
        downloadCount: v.downloads || 0,
        gameVersions: [...(v.game_versions || []), ...(v.loaders || [])],
        changelog: v.changelog || '', downloadUrl: v.files?.[0]?.url || '', fileLength: v.files?.[0]?.size || 0,
        dependencies: v.dependencies || [],
      }));
      return { ok: true, files };
    } catch (e) { return { ok: false, files: [], error: e?.message || String(e) }; }
  };
  api.curseforge.getChangelog = async () => ({ ok: true, html: '' });
  api.curseforge.installMod = async (instanceId, projectId, fileId, type) => {
    try {
      await invoke('install_content', { request: { instanceId: String(instanceId), projectId: String(projectId), versionId: String(fileId), source: 'curseforge', projectType: type || 'mod' } });
      return { ok: true, deps: null };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.modrinth.installMod = async (instanceId, file, type, versionId) => {
    try {
      const projectType = type || 'mod';
      const projectId = String(file?.project_id || file?.projectId || '');
      if (versionId && projectType === 'mod' && !projectId) {
        await invoke('add_project_from_version', { instanceId: String(instanceId), versionId: String(versionId) });
      } else {
        await invoke('install_content', {
          request: {
            instanceId: String(instanceId),
            projectId,
            versionId: versionId ? String(versionId) : null,
            source: 'modrinth',
            projectType,
          },
        });
      }
      return { ok: true, deps: null };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };

  const mapInstanceRow = (r) => ({
    id: r.id, name: r.name, loader: String(r.loader || 'vanilla').toLowerCase(), mcVersion: r.gameVersion,
    loaderVersion: r.loaderVersion || null, javaMajor: null, icon: r.icon || null, iconLayers: null,
    ...wmMeta(r), createdAt: 0, modCount: 0, sizeMb: 0, running: !!r.running,
  });
  const installModpackByCatalog = (source) => async (project, version) => {
    try {
      const projectId = String(project?.project_id || project?.id || '');
      const versionId = version ? String(version?.id || version?.raw?.id || version?.version_id || version) : null;
      const rec = await invoke('install_modpack', { projectId, versionId: versionId && versionId !== 'undefined' ? versionId : null, source });
      const rows = (await invoke('wm_overview')) || [];
      const row = rows.find((r) => r.id === rec.id) || { id: rec.id, name: rec.name, loader: rec.loader, gameVersion: rec.gameVersion, loaderVersion: rec.loaderVersion };
      return { ok: true, instance: mapInstanceRow(row) };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.modrinth.installModpack = installModpackByCatalog('modrinth');
  api.curseforge.installModpack = installModpackByCatalog('curseforge');

  // ---------- Modrinth account ecosystem: profile with token, other users, projects, sharing ----------
  const MODRINTH_API = 'https://api.modrinth.com/v2';
  const mrFetch = async (pathname, token) => {
    try {
      const headers = {};
      if (token) headers.Authorization = String(token).trim();
      const res = await fetch(MODRINTH_API + pathname, { headers, cache: 'no-store' });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = null; }
      if (!res.ok) return { ok: false, status: res.status, error: data?.description || data?.error || ('HTTP ' + res.status) };
      return { ok: true, data };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.modrinth.oauthLogin = async ({ clientId, clientSecret, port = 38471, scope = 'USER_READ' } = {}) => {
    const cid = String(clientId || '').trim();
    const secret = String(clientSecret || '').trim();
    if (!cid || !secret) return { ok: false, error: 'Укажите Client ID и Client Secret приложения Modrinth' };
    const redirectUri = 'http://127.0.0.1:' + port + '/callback';
    const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
    let listen;
    try {
      listen = invoke('wm_oauth_listen', { port, timeoutSecs: 180 });
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
    const params = new URLSearchParams({
      response_type: 'code', client_id: cid, redirect_uri: redirectUri, scope, state,
    });
    try {
      await invoke('open_external', { url: 'https://modrinth.com/auth/authorize?' + params.toString() });
    } catch {}
    let callback;
    try {
      callback = await listen;
    } catch (e) {
      return { ok: false, error: e?.message || e || 'Не удалось дождаться ответа от Modrinth' };
    }
    if (callback?.error) {
      return { ok: false, error: callback.error_description || callback.error || 'Доступ не разрешён' };
    }
    if (!callback?.code) return { ok: false, error: 'Modrinth не вернул код авторизации' };
    if (callback.state && callback.state !== state) return { ok: false, error: 'Не совпал параметр state — попробуйте войти ещё раз' };
    try {
      const body = new URLSearchParams({
        code: String(callback.code), client_id: cid, redirect_uri: redirectUri, grant_type: 'authorization_code',
      });
      const res = await fetch('https://api.modrinth.com/_internal/oauth/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: 'Basic ' + btoa(cid + ':' + secret),
        },
        body: body.toString(),
      });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = null; }
      if (!res.ok || !data?.access_token) {
        return { ok: false, status: res.status, error: data?.error_description || data?.error || ('HTTP ' + res.status) };
      }
      return { ok: true, token: String(data.access_token), tokenType: data.token_type || 'Bearer', expiresIn: Number(data.expires_in || 0) };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.modrinth.fetchJson = async (pathname) => {
    const raw = String(pathname || '');
    const url = /^https?:\/\//i.test(raw)
      ? raw
      : MODRINTH_API + (raw.startsWith('/') ? raw : '/' + raw);
    try {
      const data = await invoke('catalog_get_json', { url });
      return { ok: true, data };
    } catch (e) {
      return { ok: false, error: e?.message || String(e) };
    }
  };
  api.modrinth.account = async (token) => {
    const raw = String(token || '').trim();
    const r = await mrFetch('/user', raw);
    if (r.ok) return { ok: true, user: r.data };
    if (r.status === 401 && raw) {
      // Modrinth launcher sessions expire after two weeks; refresh keeps the sign-in alive.
      try {
        const res = await fetch(MODRINTH_API + '/session/refresh', { method: 'POST', headers: { Authorization: raw } });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          const fresh = data?.session ? String(data.session) : '';
          if (fresh) {
            const again = await mrFetch('/user', fresh);
            if (again.ok) return { ok: true, user: again.data, token: fresh };
          }
        }
      } catch { /* fall through to the original error */ }
    }
    return { ok: false, status: r.status, error: r.error };
  };
  api.modrinth.launcherLogin = async ({ port = 38472 } = {}) => {
    const listen = invoke('wm_oauth_listen', { port, timeoutSecs: 300 });
    const url = 'https://modrinth.com/auth/sign-in?' + new URLSearchParams({
      launcher: 'true', ipver: '4', port: String(port),
    }).toString();
    try {
      await invoke('open_external', { url });
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
    let callback;
    try {
      callback = await listen;
    } catch (e) {
      return { ok: false, error: e?.message || e || 'Не удалось дождаться ответа от Modrinth' };
    }
    if (callback?.error) return { ok: false, error: callback.error_description || callback.error || 'Вход отменён' };
    const token = String(callback?.code || callback?.session || '').trim();
    if (!token) return { ok: false, error: 'Modrinth не вернул токен сессии' };
    const check = await api.modrinth.account(token);
    if (!check.ok) return { ok: false, status: check.status, error: check.error || 'Сессия Modrinth не подошла' };
    return { ok: true, token: check.token || token, user: check.user };
  };
  api.modrinth.userByName = async (name) => {
    const clean = String(name || '').trim().replace(/^@/, '');
    if (!clean) return { ok: false, error: 'Введите ник Modrinth' };
    // Public Modrinth endpoints go through the Rust HTTP pool (relays + cache) first.
    const rel = await api.modrinth.fetchJson('/user/' + encodeURIComponent(clean)).catch(() => ({ ok: false }));
    if (rel?.ok && rel.data && typeof rel.data === 'object') return { ok: true, user: rel.data };
    const r = await mrFetch('/user/' + encodeURIComponent(clean));
    return r.ok ? { ok: true, user: r.data } : { ok: false, status: r.status, error: r.status === 404 ? 'Пользователь Modrinth не найден' : r.error };
  };
  api.modrinth.userProjects = async (id) => {
    const clean = String(id || '').trim();
    if (!clean) return { ok: false, projects: [], error: 'Не указан пользователь Modrinth' };
    const rel = await api.modrinth.fetchJson('/user/' + encodeURIComponent(clean) + '/projects').catch(() => ({ ok: false }));
    if (rel?.ok && Array.isArray(rel.data)) return { ok: true, projects: rel.data };
    const r = await mrFetch('/user/' + encodeURIComponent(clean) + '/projects');
    return r.ok ? { ok: true, projects: Array.isArray(r.data) ? r.data : [] } : { ok: false, projects: [], error: r.error };
  };
  api.modrinth.popularAuthors = async () => {
    let data = null;
    const rel = await api.modrinth.fetchJson('/search?limit=24&index=downloads').catch(() => ({ ok: false }));
    if (rel?.ok && rel.data) data = rel.data;
    else {
      const r = await mrFetch('/search?limit=24&index=downloads');
      if (!r.ok) return { ok: false, authors: [], error: r.error };
      data = r.data;
    }
    const seen = new Set();
    const authors = [];
    for (const hit of data?.hits || []) {
      const author = hit.author ? String(hit.author) : '';
      if (author && !seen.has(author.toLowerCase())) { seen.add(author.toLowerCase()); authors.push(author); }
    }
    return { ok: true, authors };
  };
  api.instances.export = async (id) => {
    try {
      const picked = await pickPath({ directory: true, multiple: false });
      if (!picked) return { ok: false, canceled: true };
      const sep = String.fromCharCode(92);
      let dir = String(Array.isArray(picked) ? picked[0] : picked);
      while (dir.endsWith('/') || dir.endsWith(sep)) dir = dir.slice(0, -1);
      const rows = (await invoke('wm_overview')) || [];
      const row = rows.find((r) => r.id === String(id)) || {};
      const safe = String(row.name || id).replace(/[<>:"/|?*]+/g, '_').trim() || 'modpack';
      const outputPath = dir + sep + safe + '.mrpack';
      const files = (await invoke('list_pack_export_candidates', { id: String(id) })) || [];
      await invoke('export_modpack', {
        id: String(id), outputPath, files, version: '1.0.0',
        description: 'Exported from WinModing', name: String(row.name || safe),
      });
      return { ok: true, path: outputPath };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };

  // ---------- Installed content: proper platform labels + icons from the catalog ----------
  const modIconCache = new Map();
  async function resolveProjectIcon(platform, projectId) {
    const key = platform + ':' + projectId;
    if (modIconCache.has(key)) return modIconCache.get(key);
    let url = null;
    try {
      let id = String(projectId);
      if (platform === 'curseforge' && !/^cf-/i.test(id)) id = 'cf-' + id;
      const p = await invoke('get_catalog_project', { id });
      url = p?.icon_url ? cfs(p.icon_url) : null;
    } catch {}
    modIconCache.set(key, url);
    return url;
  }
  api.content.list = async (id) => {
    const items = (await invoke('list_installed_content', { instanceId: String(id) })) || [];
    const mapped = items.map((x) => {
      const displayName = String(x.fileName || '').replace(/\.(jar|zip|litemod)(\.disabled)?$/i, '').replace(/[-_+]+/g, ' ');
      const src = String(x.source || '').toLowerCase();
      const isCurse = src.includes('curse') || String(x.projectId || '').startsWith('cf-');
      const isModrinth = src.includes('modrinth') || src === 'mr';
      const platform = isCurse ? 'curseforge' : (isModrinth ? 'modrinth' : 'local');
      const localIcon = x.iconUrl && String(x.iconUrl).startsWith('data:') ? x.iconUrl : null;
      return {
        id: x.fileName,
        kind: x.folder === 'mods' ? 'mod' : String(x.folder || '').replace(/s$/, ''),
        filename: x.fileName,
        displayName,
        enabled: !String(x.fileName || '').toLowerCase().endsWith('.disabled'),
        resolved: {
          projectId: x.projectId || null,
          versionId: x.versionId || null,
          source: platform,
          platform,
          title: x.displayName || displayName,
          icon: localIcon,
          iconUrl: localIcon,
        },
        iconUrl: localIcon,
        path: String(x.folder) + '/' + String(x.fileName),
      };
    });
    const need = mapped.filter((i) => !i.resolved.icon && i.resolved.projectId && i.resolved.platform !== 'local');
    const queue = need.slice();
    const worker = async () => {
      while (queue.length) {
        const item = queue.shift();
        const url = await resolveProjectIcon(item.resolved.platform, item.resolved.projectId);
        if (url) { item.resolved.icon = url; item.iconUrl = url; }
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    return { ok: true, items: mapped };
  };

  // ---------- Catalog helpers (unified Modrinth / CurseForge / both) ----------
  api.catalog = api.catalog || {};
  api.catalog.search = async (opts) => {
    try {
      const source = opts?.source === 'curseforge' ? 'curseforge' : (opts?.source === 'modrinth' ? 'modrinth' : 'both');
      const page = await invoke('search_catalog', {
        query: {
          text: String(opts?.query || ''),
          projectType: opts?.projectType || 'mod',
          gameVersion: opts?.gameVersion || null,
          loader: Array.isArray(opts?.loaders) ? (opts.loaders[0] || null) : (opts?.loader || null),
          loaders: Array.isArray(opts?.loaders) ? opts.loaders : [],
          categories: opts?.categoryId ? [String(opts.categoryId)] : (Array.isArray(opts?.categories) ? opts.categories : []),
          environments: Array.isArray(opts?.environments) ? opts.environments : [],
          limit: Math.min(100, Math.max(1, Number(opts?.limit || 30))),
          offset: Math.max(0, Number(opts?.offset || 0)),
          source,
          showBoth: source === 'both',
          index: opts?.sort || 'relevance',
        },
      });
      const hits = (page?.items || []).map(mapProjectHit);
      const total = Number(page?.totalHits || hits.length);
      return { ok: true, hits, results: hits, total };
    } catch (e) { return { ok: false, hits: [], results: [], total: 0, error: e?.message || String(e) }; }
  };
  api.catalog.versions = async ({ projectId, platform, gameVersion, loader }) => {
    try {
      const source = platform === 'curseforge' ? 'curseforge' : 'modrinth';
      const list = await invoke('list_project_versions', {
        id: String(projectId), source, gameVersion: String(gameVersion || ''), loader: String(loader || ''),
      });
      return { ok: true, versions: list || [] };
    } catch (e) { return { ok: false, versions: [], error: e?.message || String(e) }; }
  };
  api.catalog.install = async ({ instanceId, projectId, platform, versionId, projectType }) => {
    try {
      await invoke('install_content', {
        request: {
          instanceId: String(instanceId),
          projectId: String(projectId),
          versionId: versionId ? String(versionId) : null,
          source: platform === 'curseforge' ? 'curseforge' : 'modrinth',
          projectType: projectType || 'mod',
        },
      });
      return { ok: true };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };

  // ---------- Wardrobe: skins applied to offline / ely accounts ----------
  const WORN_KEY = 'winmoding.wornSkins.v1';
  const readWorn = () => { try { return JSON.parse(localStorage.getItem(WORN_KEY) || '{}') || {}; } catch { return {}; } };
  const wornKeyOf = (a) => String(a?.uuid || a?.id || a?.name || '').toLowerCase();
  api.skins.worn = async (account) => readWorn()[wornKeyOf(account)] || null;
  api.skins.wear = async (account, skin) => {
    if (!account || !skin) return { ok: false, error: 'Нет аккаунта или скина' };
    const all = readWorn();
    all[wornKeyOf(account)] = { id: skin.id, name: skin.name, rawName: skin.rawName || skin.id, variant: skin.variant || 'classic', dataUrl: skin.dataUrl, account: account.name };
    try { localStorage.setItem(WORN_KEY, JSON.stringify(all)); } catch {}
    window.dispatchEvent(new CustomEvent('winmoding:wornskin-changed'));
    return { ok: true };
  };
  api.skins.clearWorn = async (account) => {
    const all = readWorn();
    delete all[wornKeyOf(account)];
    try { localStorage.setItem(WORN_KEY, JSON.stringify(all)); } catch {}
    window.dispatchEvent(new CustomEvent('winmoding:wornskin-changed'));
    return { ok: true };
  };

  // ---------- Appearance: own background picture (stored as a file in the launcher folder), zoom ----------
  const BG_BASE = 'ui-background';
  api.appearance = api.appearance || {};
  api.appearance.setZoom = async (factor) => {
    const z = Math.max(0.7, Math.min(1.5, Number(factor) || 1));
    try { document.documentElement.style.zoom = String(z); document.documentElement.style.setProperty('--ui-zoom', String(z)); } catch {}
    return { ok: true, zoom: z };
  };
  const bgFilePath = async () => {
    const root = String(await invoke('app_directory').catch(() => '') || '');
    if (!root) return '';
    const ext = localStorage.getItem('winmoding.bgExt') || 'png';
    return root.replace(/[\/]+$/, '') + '\\' + BG_BASE + '.' + ext;
  };
  api.appearance.pickBackground = async () => {
    try {
      const picked = await pickPath({ directory: false, multiple: false, filters: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] });
      if (!picked) return { ok: false, canceled: true };
      const path = Array.isArray(picked) ? picked[0] : picked;
      const extMatch = /\.(png|jpe?g|webp|gif|bmp)$/i.exec(String(path));
      const ext = extMatch ? extMatch[1].toLowerCase().replace('jpeg', 'jpg') : 'png';
      const dataUrl = await invoke('read_image_data_url', { path: String(path) });
      const comma = dataUrl.indexOf(',');
      if (comma < 0) return { ok: false, error: 'Не удалось прочитать изображение' };
      localStorage.setItem('winmoding.bgExt', ext);
      const dest = await bgFilePath();
      if (!dest) return { ok: false, error: 'Не найден каталог лаунчера' };
      await invoke('wm_write_binary_file', { path: dest, dataBase64: dataUrl.slice(comma + 1) });
      return { ok: true, file: 'custom-bg-' + Date.now() };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.appearance.getBackground = async () => {
    try {
      const path = await bgFilePath();
      if (!path) return { ok: false };
      const dataUrl = await invoke('read_image_data_url', { path });
      if (!dataUrl) return { ok: false };
      return { ok: true, dataUrl };
    } catch { return { ok: false }; }
  };
  api.appearance.clearBackground = async () => {
    try {
      const path = await bgFilePath();
      if (path) await invoke('wm_remove', { path }).catch(() => {});
    } catch {}
    return { ok: true };
  };

  // The scene picture behind the character on the "Игровой" home screen is a
  // separate file, so choosing it never replaces the launcher background.
  const SCENE_BASE = 'ui-scene';
  const sceneFilePath = async () => {
    const root = String(await invoke('app_directory').catch(() => '') || '');
    if (!root) return '';
    const ext = localStorage.getItem('winmoding.sceneExt') || 'png';
    return root.replace(/[\/]+$/, '') + '\\' + SCENE_BASE + '.' + ext;
  };
  api.appearance.pickSceneBackground = async () => {
    try {
      const picked = await pickPath({ directory: false, multiple: false, filters: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] });
      if (!picked) return { ok: false, canceled: true };
      const path = Array.isArray(picked) ? picked[0] : picked;
      const extMatch = /\.(png|jpe?g|webp|gif|bmp)$/i.exec(String(path));
      const ext = extMatch ? extMatch[1].toLowerCase().replace('jpeg', 'jpg') : 'png';
      const dataUrl = await invoke('read_image_data_url', { path: String(path) });
      const comma = dataUrl.indexOf(',');
      if (comma < 0) return { ok: false, error: 'Не удалось прочитать картинку' };
      localStorage.setItem('winmoding.sceneExt', ext);
      const dest = await sceneFilePath();
      if (!dest) return { ok: false, error: 'Не найдена папка лаунчера' };
      await invoke('wm_write_binary_file', { path: dest, dataBase64: dataUrl.slice(comma + 1) });
      return { ok: true, file: 'custom-scene-' + Date.now() };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.appearance.getSceneBackground = async () => {
    try {
      const path = await sceneFilePath();
      if (!path) return { ok: false };
      const dataUrl = await invoke('read_image_data_url', { path });
      if (!dataUrl) return { ok: false };
      return { ok: true, dataUrl };
    } catch { return { ok: false }; }
  };
  api.appearance.clearSceneBackground = async () => {
    try {
      const path = await sceneFilePath();
      if (path) await invoke('wm_remove', { path }).catch(() => {});
    } catch {}
    return { ok: true };
  };

  // JVM flags: whitespace separated, with "..." or '...' for values containing spaces.
  function splitArgsText(raw) {
    const text = String(raw || '').trim();
    if (!text) return [];
    const out = [];
    let cur = '';
    let quote = null;
    let has = false;
    const BS = String.fromCharCode(92);
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (quote) {
        if (ch === quote) quote = null;
        else if (ch === BS && i + 1 < text.length) { i += 1; cur += text[i]; }
        else cur += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        has = true;
      } else if (ch === ' ' || ch === String.fromCharCode(9) || ch === String.fromCharCode(10) || ch === String.fromCharCode(13)) {
        if (cur.length || has) { out.push(cur); cur = ''; has = false; }
      } else {
        cur += ch;
      }
    }
    if (cur.length || has) out.push(cur);
    return out;
  }

  // ---------- Instance files (FilesTab / FileEditorModal): real disk access via Rust ----------
  const BS = String.fromCharCode(92);
  const CR = String.fromCharCode(13);
  const LF = String.fromCharCode(10);
  const CRLF = CR + LF;
  const BOM_CHAR = String.fromCharCode(0xFEFF);
  const cleanRel = (rel) => {
    let out = String(rel || '').split(BS).join('/');
    while (out.startsWith('/')) out = out.slice(1);
    return out;
  };
  const stripTrail = (p) => {
    let out = String(p || '');
    while (out.endsWith('/') || out.endsWith(BS)) out = out.slice(0, -1);
    return out;
  };
  const instRoot = (id) => invoke('instance_full_path', { id: String(id) });
  const errText = (e) => String((e && e.message) || e || 'Ошибка');
  const fileEntry = (e) => ({
    name: String(e.name || ''),
    isDir: e.kind === 'directory' || e.isDir === true,
    size: Number(e.size || 0),
    mtime: Number(e.modified_at != null ? e.modified_at : (e.mtime || 0)),
    editable: e.editable !== false,
  });
  const fullRel = async (id, rel) => {
    const base = stripTrail(String(await instRoot(id)));
    const clean = cleanRel(rel);
    return clean ? base + '/' + clean : base;
  };
  api.instances.openFolder = async (id, subpath = '') => {
    try {
      const base = stripTrail(String(await instRoot(id)));
      const rel = cleanRel(subpath);
      await invoke('open_external', { url: rel ? base + '/' + rel : base });
      return { ok: true };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.files.list = async (instanceId, relPath = '') => {
    try {
      const entries = (await invoke('wm_list_dir', { path: await fullRel(instanceId, relPath) })) || [];
      return { ok: true, entries: entries.map(fileEntry) };
    } catch (e) { return { ok: false, entries: [], error: errText(e) }; }
  };
  api.files.search = async (instanceId, relPath = '', query = '') => {
    try {
      const needle = String(query || '').trim().toLowerCase();
      if (!needle) return { ok: true, results: [], truncated: false };
      const results = [];
      let truncated = false;
      const queue = [{ rel: cleanRel(relPath), depth: 0 }];
      while (queue.length && !truncated) {
        const cur = queue.shift();
        let entries = [];
        try { entries = (await invoke('wm_list_dir', { path: await fullRel(instanceId, cur.rel) })) || []; } catch { entries = []; }
        for (const raw of entries) {
          const e = fileEntry(raw);
          const rel = cur.rel ? cur.rel + '/' + e.name : e.name;
          if (e.name.toLowerCase().includes(needle)) {
            if (results.length >= 500) { truncated = true; break; }
            results.push({ ...e, relPath: rel });
          }
          if (e.isDir && cur.depth < 6) queue.push({ rel, depth: cur.depth + 1 });
        }
      }
      return { ok: true, results, truncated };
    } catch (e) { return { ok: false, results: [], truncated: false, error: errText(e) }; }
  };
  api.files.readText = async (instanceId, relPath) => {
    try {
      const path = await fullRel(instanceId, relPath);
      let content = String((await invoke('wm_read_text_file', { path })) ?? '');
      const bom = content.charCodeAt(0) === 0xFEFF;
      if (bom) content = content.slice(1);
      const eol = content.includes(CRLF) ? CRLF : LF;
      const size = content.length;
      content = content.split(CRLF).join(LF).split(CR).join(LF);
      return { ok: true, content, bom, eol, size };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.files.writeText = async (instanceId, relPath, options = {}) => {
    try {
      const path = await fullRel(instanceId, relPath);
      const eol = options.eol === CRLF ? CRLF : LF;
      let text = String(options.content ?? '').split(CRLF).join(LF).split(CR).join(LF);
      if (eol === CRLF) text = text.split(LF).join(CRLF);
      if (options.bom) text = BOM_CHAR + text;
      if (options.backup) {
        try {
          const old = await invoke('wm_read_text_file', { path });
          if (typeof old === 'string') await invoke('wm_write_text_file', { path: path + '.bak', content: old });
        } catch {}
      }
      await invoke('wm_write_text_file', { path, content: text });
      return { ok: true };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.files.mkdir = async (instanceId, relPath, name) => {
    try {
      const dir = cleanRel(relPath);
      await invoke('wm_create_dir', { path: await fullRel(instanceId, dir ? dir + '/' + name : name) });
      return { ok: true };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.files.createFile = async (instanceId, relPath, name) => {
    try {
      const dir = cleanRel(relPath);
      await invoke('wm_write_text_file', { path: await fullRel(instanceId, dir ? dir + '/' + name : name), content: '' });
      return { ok: true };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.files.delete = async (instanceId, relPath) => {
    try { await invoke('wm_remove', { path: await fullRel(instanceId, relPath) }); return { ok: true }; }
    catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.files.rename = async (instanceId, relPath, newName) => {
    try {
      await invoke('wm_rename', { path: await fullRel(instanceId, relPath), newName: String(newName) });
      return { ok: true };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.files.open = async (instanceId, relPath) => {
    try { await invoke('open_external', { url: await fullRel(instanceId, relPath) }); return { ok: true }; }
    catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.files.reveal = async (instanceId, relPath) => {
    try {
      const clean = cleanRel(relPath);
      const slash = clean.lastIndexOf('/');
      const parentRel = slash >= 0 ? clean.slice(0, slash) : '';
      await invoke('open_external', { url: await fullRel(instanceId, parentRel) });
      return { ok: true };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };

  // ---------- Saved worlds (WorldsTab): wm_instance_worlds + pins in localStorage ----------
  const WORLD_PINS_KEY = 'winmoding.worldPins.v1';
  const readWorldPins = () => { try { return JSON.parse(localStorage.getItem(WORLD_PINS_KEY) || '{}') || {}; } catch { return {}; } };
  const saveWorldPins = (pins) => { try { localStorage.setItem(WORLD_PINS_KEY, JSON.stringify(pins)); } catch {} };
  const worldPinKey = (id, name) => String(id) + ':' + String(name);
  api.instances.listSaves = async (id) => {
    try {
      const list = (await invoke('wm_instance_worlds', { id: String(id) })) || [];
      const pins = readWorldPins();
      return list.map((w) => ({
        name: String(w.name || ''),
        icon: w.icon || null,
        mtime: Number(w.modified || 0) * 1000,
        size: Number(w.size || 0),
        pinned: !!pins[worldPinKey(id, w.name)],
        canQuickPlay: true,
      }));
    } catch { return []; }
  };
  api.instances.getSaveSizes = async (id) => {
    try {
      const list = (await invoke('wm_instance_worlds', { id: String(id) })) || [];
      const sizes = {};
      for (const w of list) sizes[w.name] = Number(w.size || 0);
      return { ok: true, sizes };
    } catch { return { ok: false, sizes: {} }; }
  };
  api.instances.deleteSave = async (id, name) => {
    try {
      const base = stripTrail(String(await instRoot(id)));
      await invoke('wm_remove', { path: base + '/saves/' + String(name) });
      return { ok: true };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.instances.duplicate = async (id) => {
    try {
      const rec = await invoke('duplicate_instance', { id: String(id) });
      return { ok: true, instance: await mappedInstance(rec.id)() };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.instances.setWorldPinned = async (id, name, pinned) => {
    const pins = readWorldPins();
    const k = worldPinKey(id, name);
    if (pinned) pins[k] = true; else delete pins[k];
    saveWorldPins(pins);
    return { ok: true };
  };

  // Выбор файлов через проводник и копирование в папку сборки (Rust wm_copy_files).
  api.files.addFiles = async (instanceId, relPath = '') => {
    try {
      const picked = await pickPath({ directory: false, multiple: true, filters: [] });
      const paths = (Array.isArray(picked) ? picked : (picked ? [picked] : [])).filter(Boolean).map(String);
      if (!paths.length) return { ok: true, added: [] };
      const destDir = await fullRel(instanceId, relPath);
      const added = (await invoke('wm_copy_files', { destDir, paths })) || [];
      return { ok: true, added };
    } catch (e) { return { ok: false, added: [], error: errText(e) }; }
  };
  api.files.copyInDropped = async () => ({ ok: false, added: [], error: 'Перетаскивание файлов сюда не поддерживается — откройте папку сборки в проводнике' });

  // ---------- Content updates (ContentTab): Rust checks Modrinth projects, install_content applies them ----------
  api.content.checkUpdate = async (instanceId, item) => {
    try {
      const updates = (await invoke('check_content_updates', { id: String(instanceId) })) || [];
      const pid = String(item?.resolved?.projectId || item?.projectId || '');
      const hit = updates.find((u) => String(u.projectId || '') === pid);
      if (!hit || hit.outdated === false) return { ok: true, update: false };
      return { ok: true, update: { latestId: hit.latestId, versionNumber: hit.latestNumber, projectId: pid } };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.content.applyUpdate = async (instanceId, item, update) => {
    try {
      const platform = item?.resolved?.platform || 'modrinth';
      if (platform !== 'modrinth') return { ok: false, error: 'Обновление CurseForge-проектов пока недоступно' };
      await invoke('install_content', {
        request: {
          instanceId: String(instanceId),
          projectId: String(item?.resolved?.projectId || ''),
          versionId: update?.latestId ? String(update.latestId) : null,
          source: 'modrinth',
          projectType: item?.kind || 'mod',
        },
      });
      return { ok: true };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.content.addFiles = async (instanceId, kind) => {
    try {
      const folder = kind === 'shader' ? 'shaderpacks' : (kind === 'resourcepack' ? 'resourcepacks' : 'mods');
      const picked = await pickPath({ directory: false, multiple: true, filters: [] });
      const paths = (Array.isArray(picked) ? picked : (picked ? [picked] : [])).filter(Boolean).map(String);
      if (!paths.length) return { ok: true, added: [] };
      const posix = stripTrail(String(await instRoot(instanceId)).split(BS).join('/'));
      const destDir = posix + '/' + folder;
      const added = (await invoke('wm_copy_files', { destDir, paths })) || [];
      return { ok: true, added };
    } catch (e) { return { ok: false, added: [], error: errText(e) }; }
  };
  api.content.addDropped = async () => ({ ok: false, added: [], skipped: [], error: 'Перетаскивание файлов в окно пока не поддерживается — используйте кнопку «Добавить файлы»' });

  // ---------- Import from other launchers (Rust import_scan / import_instance_from_launcher) ----------
  const IMPORT_LAUNCHERS = [
    { id: 'prismlauncher', label: 'Prism Launcher / MultiMC' },
    { id: 'atlauncher', label: 'ATLauncher' },
    { id: 'gdlauncher', label: 'GDLauncher' },
    { id: 'curseforgeapp', label: 'CurseForge' },
  ];
  const importCustomFolders = () => { try { return JSON.parse(localStorage.getItem('winmoding.importFolders.v1') || '[]') || []; } catch { return []; } };
  const scanLauncher = async (id, root) => {
    try {
      const list = (await invoke('import_scan', { launcher: String(id), path: String(root) })) || [];
      return list.map((p) => ({ root: p.root, key: p.key, name: p.name, loader: String(p.loader || 'vanilla').toLowerCase(), mcVersion: p.mcVersion || '', icon: p.icon || null }));
    } catch { return []; }
  };
  const detectLaunchers = async () => {
    const launchers = {};
    for (const known of IMPORT_LAUNCHERS) {
      const path = await invoke('import_default_launcher_path', { launcher: known.id }).catch(() => null);
      if (!path) continue;
      const instances = await scanLauncher(known.id, path);
      if (instances.length) launchers[known.id] = { label: known.label, instances };
    }
    for (const f of importCustomFolders()) {
      const instances = await scanLauncher(f.launcher, f.root);
      if (!instances.length) continue;
      const known = IMPORT_LAUNCHERS.find((k) => k.id === f.launcher);
      const label = (known ? known.label : f.launcher) + ' · ' + (String(f.root || '').split(String.fromCharCode(92)).pop() || f.root);
      const prev = launchers[f.launcher]?.instances || [];
      launchers[f.launcher] = { label, instances: [...prev, ...instances.filter((i) => !prev.some((p) => p.root === i.root && p.key === i.key))] };
    }
    return launchers;
  };
  api.importers = api.importers || {};
  api.importers.onImportProgress = api.importers.onImportProgress || (() => () => {});
  api.importers.detect = async () => {
    try {
      return { ok: true, launchers: await detectLaunchers(), known: IMPORT_LAUNCHERS.map((k) => ({ id: k.id, label: k.label })) };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.importers.size = async (launcherId, root, key) => {
    try {
      const bytes = await invoke('import_profile_size', { launcher: String(launcherId), path: String(root), key: String(key) });
      return { ok: true, bytes: Number(bytes) || 0 };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.importers.addFolder = async () => {
    try {
      const picked = await pickPath({ directory: true, multiple: false, filters: [] });
      if (!picked) return { ok: false, canceled: true };
      const path = Array.isArray(picked) ? picked[0] : picked;
      const scan = await invoke('import_detect_folder', { path: String(path) });
      const extra = importCustomFolders();
      if (!extra.some((f) => f.launcher === scan.launcher && f.root === scan.root)) {
        extra.push({ launcher: scan.launcher, root: scan.root });
        try { localStorage.setItem('winmoding.importFolders.v1', JSON.stringify(extra)); } catch { /* ignore */ }
      }
      const known = IMPORT_LAUNCHERS.find((k) => k.id === scan.launcher);
      const launchers = await detectLaunchers();
      return { ok: true, launchers, known: IMPORT_LAUNCHERS.map((k) => ({ id: k.id, label: k.label })), added: { label: known ? known.label : scan.launcher, root: scan.root } };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.importers.import = async (launcherId, root, key, id, mode) => {
    if (mode === 'link') return { ok: false, error: 'Импорт без копирования пока недоступен — снимите галочку «Не копировать»' };
    try {
      const rec = await invoke('import_instance_from_launcher', { launcher: String(launcherId), path: String(root), profile: String(key) });
      return { ok: true, instance: await mappedInstance(rec.id)() };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };

  // ---------- Screenshots editor actions (clipboard, save copy/replace, bulk export) ----------
  const bytesToBase64 = (bytes) => {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(binary);
  };
  api.screenshots.copyBytes = async (bytes) => {
    try {
      const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([data], { type: 'image/png' }) })]);
      return { ok: true };
    } catch { return { ok: false, error: 'Буфер обмена недоступен' }; }
  };
  api.screenshots.saveEdited = async (instanceId, filename, bytes, mode) => {
    try {
      const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
      const origName = String(filename || 'screenshot.png');
      const baseName = origName.toLowerCase().endsWith('.png') ? origName.slice(0, -4) : origName;
      const dir = stripTrail(String(await instRoot(instanceId))) + '/screenshots';
      let name = origName;
      if (mode !== 'replace') {
        const existing = (await invoke('wm_list_dir', { path: dir }).catch(() => [])) || [];
        let n = 1;
        while (n < 1000) {
          name = n === 1 ? baseName + '-edit.png' : baseName + '-edit-' + n + '.png';
          if (!existing.some((e) => String(e.name || '').toLowerCase() === name.toLowerCase())) break;
          n += 1;
        }
      }
      await invoke('wm_write_binary_file', { path: dir + '/' + name, dataBase64: bytesToBase64(data) });
      return { ok: true, filename: name };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.screenshots.saveMany = async (items) => {
    try {
      const picked = await pickPath({ directory: true, multiple: false, filters: [] });
      if (!picked) return { ok: false, canceled: true };
      const dest = Array.isArray(picked) ? picked[0] : picked;
      const paths = [];
      for (const it of (items || [])) {
        const hit = (shotIndex || []).find((x) => String(x.instanceId) === String(it.instanceId) && String(x.fileName) === String(it.filename));
        if (hit?.path) paths.push(String(hit.path));
      }
      if (!paths.length) return { ok: false, error: 'Скриншоты не найдены' };
      const copied = (await invoke('wm_export_files', { destDir: String(dest), paths })) || [];
      return { ok: true, count: copied.length };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };

  // ---------- Master game options (remember this build's options.txt, apply it to another) ----------
  const MASTER_OPTIONS_KEY = 'winmoding.masterOptions.v1';
  const readStoredJson = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
  const writeStoredJson = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } };
  api.masterOptions = api.masterOptions || {};
  api.masterOptions.status = async (instanceId) => {
    try {
      const entries = (await invoke('wm_list_dir', { path: await fullRel(instanceId, '') })) || [];
      const hasFile = entries.some((e) => String(e.name || '').toLowerCase() === 'options.txt');
      const master = readStoredJson(MASTER_OPTIONS_KEY);
      return { ok: true, hasFile, state: hasFile ? 'ready' : 'nofile', hasMaster: !!(master && master.content) };
    } catch (e) { return { ok: false, hasFile: false, error: errText(e) }; }
  };
  api.masterOptions.capture = async (instanceId) => {
    try {
      const path = await fullRel(instanceId, 'options.txt');
      const content = String(await invoke('wm_read_text_file', { path }));
      const lines = content.split(String.fromCharCode(10));
      const count = lines.filter((line) => line.indexOf(':') > 0).length;
      writeStoredJson(MASTER_OPTIONS_KEY, { content, savedAt: Date.now(), count });
      return { ok: true, count };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.masterOptions.apply = async (instanceId) => {
    try {
      const master = readStoredJson(MASTER_OPTIONS_KEY);
      if (!master || !master.content) return { ok: false, error: 'Сначала запомните настройки игры в любой сборке.' };
      const path = await fullRel(instanceId, 'options.txt');
      const target = String(await invoke('wm_read_text_file', { path }));
      const NL = String.fromCharCode(10);
      const masterMap = new Map();
      for (const line of String(master.content).split(NL)) {
        const i = line.indexOf(':');
        if (i > 0) {
          const key = line.slice(0, i);
          // The version service line belongs to the source profile's game version.
          if (key !== 'version') masterMap.set(key, line.slice(i + 1));
        }
      }
      const out = [];
      const seen = new Set();
      let changed = 0;
      for (const line of target.split(NL)) {
        const i = line.indexOf(':');
        if (i > 0 && masterMap.has(line.slice(0, i))) {
          const key = line.slice(0, i);
          seen.add(key);
          const next = key + ':' + masterMap.get(key);
          if (next !== line) changed += 1;
          out.push(next);
        } else {
          out.push(line);
        }
      }
      for (const [key, value] of masterMap) {
        if (!seen.has(key)) { out.push(key + ':' + value); changed += 1; }
      }
      if (changed > 0) {
        try { await invoke('wm_write_text_file', { path: path + '.winmoding-bak', content: target }); } catch { /* backup is best-effort */ }
        await invoke('wm_write_text_file', { path, content: out.join(NL) });
      }
      return { ok: true, changed, note: changed ? ('Готово, изменено параметров: ' + changed + '. Прежний файл настроек сохранён как options.txt.winmoding-bak. Запустите игру, чтобы увидеть результат.') : 'Настройки этой сборки уже совпадают с эталоном.' };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.masterOptions.clear = async () => { try { localStorage.removeItem(MASTER_OPTIONS_KEY); } catch { /* ignore */ } return { ok: true }; };
  api.masterOptions.get = async () => ({ ok: true, master: readStoredJson(MASTER_OPTIONS_KEY) });

  // ---------- Game options transfer (all options.txt settings between profiles, export/import) ----------
  const GO_NL = String.fromCharCode(10);
  const GO_CR = String.fromCharCode(13);
  const GO_CARRY_FILE = 'winmoding-game-options.json';
  const GO_BAK_SUFFIX = '.winmoding-bak';
  const goStripBom = (text) => String(text || '').replace(String.fromCharCode(0xFEFF), '');
  const goSplitLines = (text) => goStripBom(text).split(GO_CR + GO_NL).join(GO_NL).split(GO_NL);
  function goParseOptionsText(text) {
    const entries = new Map();
    for (const line of goSplitLines(text)) {
      if (!line) continue;
      const i = line.indexOf(':');
      if (i <= 0) continue;
      const key = line.slice(0, i);
      if (!key || key.indexOf(String.fromCharCode(0)) >= 0) continue;
      entries.set(key, line.slice(i + 1));
    }
    return entries;
  }
  function goSummarize(entries) {
    const transfer = goTransferable(entries);
    const get = (keys) => { for (const k of keys) { if (transfer.has(k)) return transfer.get(k); } return null; };
    let keybinds = 0;
    for (const k of transfer.keys()) { if (k.startsWith('key_key.')) keybinds += 1; }
    return {
      total: transfer.size,
      keybinds,
      music: get(['soundCategory_music', 'musicVolume']),
      sensitivity: get(['mouseSensitivity']),
      fov: get(['fov']),
    };
  }
  // options.txt has a service line version:<dataVersion> that belongs to the game version of the file.
  // It is never transferred or restored, so another Minecraft version does not try to migrate wrongly.
  function goTransferable(entries) {
    const out = new Map();
    for (const [key, value] of entries) { if (key === 'version') continue; out.set(key, value); }
    return out;
  }
  function goMergeContent(targetContent, sourceEntries, onlyMissing) {
    const lines = targetContent != null ? goSplitLines(targetContent) : [];
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    const present = new Set();
    const out = [];
    let changed = 0;
    let added = 0;
    for (const line of lines) {
      const i = line.indexOf(':');
      if (i > 0) {
        const key = line.slice(0, i);
        present.add(key);
        if (sourceEntries.has(key)) {
          const next = key + ':' + sourceEntries.get(key);
          if (next !== line) {
            if (onlyMissing) out.push(line);
            else { out.push(next); changed += 1; }
          } else out.push(line);
        } else out.push(line);
      } else out.push(line);
    }
    for (const [key, value] of sourceEntries) {
      if (present.has(key)) continue;
      out.push(key + ':' + value);
      added += 1;
    }
    return { content: out.join(GO_NL) + (out.length ? GO_NL : ''), changed, added };
  }
  async function goHasOptionsFile(instanceId) {
    const entries = (await invoke('wm_list_dir', { path: await fullRel(instanceId, '') })) || [];
    return entries.some((e) => String(e.name || '').toLowerCase() === 'options.txt');
  }
  async function goReadOptions(instanceId) {
    const path = await fullRel(instanceId, 'options.txt');
    const exists = await goHasOptionsFile(instanceId).catch(() => false);
    if (!exists) return { exists: false, path, content: '', entries: new Map() };
    const content = String(await invoke('wm_read_text_file', { path }));
    return { exists: true, path, content, entries: goParseOptionsText(content) };
  }
  async function goReadCarryover(instanceId) {
    try {
      const path = await fullRel(instanceId, GO_CARRY_FILE);
      const data = JSON.parse(String(await invoke('wm_read_text_file', { path })));
      const entries = new Map();
      if (data && Array.isArray(data.entries)) {
        for (const row of data.entries) {
          if (Array.isArray(row) && row.length >= 2) entries.set(String(row[0]), String(row[1]));
        }
      }
      return entries;
    } catch { return new Map(); }
  }
  async function goWriteCarryover(instanceId, entries, sourceInfo) {
    try {
      const path = await fullRel(instanceId, GO_CARRY_FILE);
      const payload = {
        format: 'winmoding-game-options',
        formatVersion: 1,
        savedAt: new Date().toISOString(),
        source: sourceInfo || null,
        entries: [...entries.entries()],
      };
      await invoke('wm_write_text_file', { path, content: JSON.stringify(payload, null, 2) });
    } catch { /* waiting-settings backup is best-effort */ }
  }
  async function goMergeIntoInstance(instanceId, sourceEntries, sourceInfo) {
    const cleanSource = goTransferable(sourceEntries || new Map());
    if (cleanSource.size === 0) return { ok: false, error: 'В источнике нет параметров настроек.' };
    const running = await invoke('instance_is_running', { id: String(instanceId) }).catch(() => false);
    if (running) return { ok: false, error: 'Сборка запущена — закройте игру и повторите.' };
    const target = await goReadOptions(instanceId);
    const merged = goMergeContent(target.exists ? target.content : null, cleanSource, false);
    const wrote = !target.exists || merged.changed > 0 || merged.added > 0;
    if (wrote) {
      if (target.exists) {
        try { await invoke('wm_write_text_file', { path: target.path + GO_BAK_SUFFIX, content: target.content }); } catch { /* backup is best-effort */ }
      }
      await invoke('wm_write_text_file', { path: target.path, content: merged.content });
    }
    await goWriteCarryover(instanceId, cleanSource, sourceInfo);
    return {
      ok: true,
      total: cleanSource.size,
      changed: merged.changed,
      added: merged.added,
      backup: target.exists && wrote,
      created: !target.exists,
      summary: goSummarize(cleanSource),
    };
  }
  async function goRestorePending(instanceId) {
    try {
      const carry = await goReadCarryover(instanceId);
      if (!carry.size) return 0;
      const target = await goReadOptions(instanceId);
      if (!target.exists) return 0;
      const merged = goMergeContent(target.content, carry, true);
      if (merged.added > 0) await invoke('wm_write_text_file', { path: target.path, content: merged.content });
      return merged.added;
    } catch { return 0; }
  }
  api.gameOptions = api.gameOptions || {};
  api.gameOptions.status = async (instanceId) => {
    try {
      const file = await goReadOptions(instanceId);
      const carry = await goReadCarryover(instanceId);
      return { ok: true, hasFile: file.exists, summary: goSummarize(file.entries), carryover: carry.size };
    } catch (e) { return { ok: false, error: errText(e), hasFile: false, summary: goSummarize(new Map()), carryover: 0 }; }
  };
  api.gameOptions.transfer = async (fromId, toId) => {
    try {
      if (String(fromId) === String(toId)) return { ok: false, error: 'Выберите другой профиль-источник.' };
      const source = await goReadOptions(fromId);
      if (!source.exists) return { ok: false, error: 'У исходной сборки ещё нет файла options.txt — запустите её один раз и выйдите из игры.' };
      if (goTransferable(source.entries).size === 0) return { ok: false, error: 'В файле настроек источника нет параметров.' };
      const res = await goMergeIntoInstance(toId, source.entries, { kind: 'profile', id: String(fromId) });
      if (!res.ok) return res;
      return { ...res, format: 'profile' };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.gameOptions.buildExportPayload = async (instanceId) => {
    try {
      const source = await goReadOptions(instanceId);
      if (!source.exists) return { ok: false, error: 'У этой сборки ещё нет файла options.txt — запустите её один раз и выйдите из игры.' };
      if (source.entries.size === 0) return { ok: false, error: 'В файле настроек нет параметров.' };
      const rows = (await invoke('wm_overview').catch(() => [])) || [];
      const row = rows.find((r) => String(r.id) === String(instanceId)) || {};
      const entries = [...goTransferable(source.entries).entries()];
      const options = {};
      for (const [key, value] of entries) options[key] = value;
      const payload = {
        format: 'winmoding-game-settings',
        formatVersion: 1,
        exportedAt: new Date().toISOString(),
        minecraftVersion: String(row.gameVersion || ''),
        loader: String(row.loader || ''),
        profileName: String(row.name || instanceId),
        summary: goSummarize(source.entries),
        entries,
        options,
      };
      const rawName = String(row.name || 'profile');
      let safeName = '';
      for (const ch of rawName) {
        const code = ch.charCodeAt(0);
        const ok = (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || (code >= 1040 && code <= 1103) || code === 1105 || code === 1025 || ch === '_' || ch === '-';
        safeName += ok ? ch : '-';
      }
      while (safeName.indexOf('--') >= 0) safeName = safeName.replace('--', '-');
      while (safeName.charAt(0) === '-') safeName = safeName.slice(1);
      while (safeName.charAt(safeName.length - 1) === '-') safeName = safeName.slice(0, -1);
      safeName = safeName.slice(0, 40) || 'profile';
      const mc = String(row.gameVersion || '');
      const defaultName = 'winmoding-settings-' + safeName + (mc ? '-' + mc : '') + '.json';
      return { ok: true, payload, defaultName, total: entries.length, summary: payload.summary };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.gameOptions.exportFile = async (instanceId) => {
    try {
      const built = await api.gameOptions.buildExportPayload(instanceId);
      if (!built.ok) return built;
      const path = await invoke('wm_export_text_file', { defaultName: built.defaultName, filters: ['json'], content: JSON.stringify(built.payload, null, 2) });
      if (!path) return { ok: false, canceled: true };
      return { ok: true, path: String(path), total: built.total, summary: built.summary };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  function goParseSettingsContent(content) {
    const text = goStripBom(String(content || '')).trim();
    if (!text) return { ok: false, error: 'Файл пустой.' };
    if (text.charAt(0) === '{' || text.charAt(0) === '[') {
      let data;
      try { data = JSON.parse(text); } catch (e) { return { ok: false, error: 'Не удалось прочитать JSON: ' + errText(e) }; }
      const entries = new Map();
      const add = (k, v) => {
        if (k == null) return;
        const key = String(k);
        if (!key || key.indexOf(GO_NL) >= 0 || key.indexOf(GO_CR) >= 0) return;
        if (v == null || typeof v === 'object') return;
        entries.set(key, String(v));
      };
      if (data && Array.isArray(data.entries)) {
        for (const row of data.entries) { if (Array.isArray(row) && row.length >= 2) add(row[0], row[1]); }
      } else if (Array.isArray(data)) {
        for (const row of data) { if (Array.isArray(row) && row.length >= 2) add(row[0], row[1]); }
      } else if (data && data.options && typeof data.options === 'object') {
        for (const k of Object.keys(data.options)) add(k, data.options[k]);
      } else if (data && typeof data === 'object') {
        for (const k of Object.keys(data)) add(k, data[k]);
      }
      if (entries.size === 0) return { ok: false, error: 'В файле не найдено параметров настроек.' };
      return { ok: true, entries, format: (data && data.format) || 'json' };
    }
    const entries = goParseOptionsText(text);
    if (entries.size === 0) return { ok: false, error: 'Не удалось распознать файл настроек: ожидается файл WinModing (.json) или options.txt.' };
    return { ok: true, entries, format: 'options.txt' };
  }
  api.gameOptions.parseImportContent = (content) => goParseSettingsContent(content);
  api.gameOptions.applyImportContent = async (toId, content, sourceInfo) => {
    try {
      const parsed = goParseSettingsContent(content);
      if (!parsed.ok) return parsed;
      const res = await goMergeIntoInstance(toId, parsed.entries, sourceInfo || { kind: 'file' });
      if (!res.ok) return res;
      return { ...res, format: parsed.format };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.gameOptions.importFile = async (toId) => {
    try {
      const picked = await invoke('wm_import_text_file', { filters: ['json', 'txt'] });
      if (!picked) return { ok: false, canceled: true };
      return await api.gameOptions.applyImportContent(toId, picked.content, { kind: 'file', path: String(picked.path || '') });
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.gameOptions.restorePending = (instanceId) => goRestorePending(instanceId);
  async function restorePendingGameOptions(instanceId) { await goRestorePending(instanceId); }

  // ---------- Honest answers for operations that are not implemented in Rust yet ----------
  api.java = api.java || {};
  api.java.browse = async () => {
    try {
      const picked = await pickPath({ directory: false, multiple: false, filters: ['exe'] });
      if (!picked) return { ok: false, canceled: true };
      return { ok: true, path: String(Array.isArray(picked) ? picked[0] : picked) };
    } catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.instances.checkPackUpdate = async () => ({ ok: false, error: 'Проверка обновлений сборки пока недоступна' });
  api.instances.updatePack = async () => ({ ok: false, error: 'Обновление сборки пока недоступно' });
  api.app.createShortcut = async () => ({ ok: false, error: 'Создание ярлыков на рабочем столе пока недоступно' });
  api.installs = api.installs || {};
  api.installs.control = async () => ({ ok: false, error: 'Пауза и отмена загрузок пока не поддерживаются' });

  // Горизонт (Rust/Horizon): нативные моды и выбор релиза в этой сборке не реализованы —
  // честно сообщаем об этом вместо ложного успеха и падений в UI.
  api.instances.horizonReleases = async () => ({ ok: false, error: 'Выбор версии Horizon пока недоступен в этой сборке лаунчера' });
  api.instances.setHorizonVersion = async () => ({ ok: false, error: 'Выбор версии Horizon пока недоступен в этой сборке лаунчера' });
  api.horizonNative = api.horizonNative || {};
  api.horizonNative.status = async () => ({ ok: false, error: 'Нативные моды Horizon пока недоступны в этой сборке лаунчера' });
  api.horizonNative.build = async () => ({ ok: false, error: 'Сборка нативных модов Horizon пока недоступна в этой сборке лаунчера' });
  api.horizonNative.setProfile = async () => ({ ok: false, error: 'Профиль сборки Horizon пока недоступен' });
  api.horizonNative.setGithubToken = async () => ({ ok: false, error: 'Токен GitHub для сборки Horizon пока недоступен' });
  api.horizonNative.clearGithubToken = async () => ({ ok: false, error: 'Токен GitHub для сборки Horizon пока недоступен' });
  api.horizonMods = api.horizonMods || {};
  const horizonUnavailable = 'Моды Horizon пока недоступны в этой сборке лаунчера';
  api.horizonMods.list = async () => ({ ok: false, items: [], error: horizonUnavailable });
  api.horizonMods.setEnabled = async () => ({ ok: false, error: horizonUnavailable });
  api.horizonMods.remove = async () => ({ ok: false, error: horizonUnavailable });
  api.horizonMods.pickFiles = async () => ({ ok: false, added: [], errors: [], error: horizonUnavailable });
  api.horizonMods.installGithub = async () => ({ ok: false, added: [], errors: [], error: horizonUnavailable });
  api.horizonMods.installDropped = async () => ({ ok: false, added: [], errors: [], error: horizonUnavailable });
  api.horizonMods.catalog = async () => ({ ok: false, projects: [], error: horizonUnavailable });
  api.horizonMods.installProject = async () => ({ ok: false, error: horizonUnavailable });

  // ---------- Recents: real saved worlds across builds, dismissal remembered locally ----------
  const RECENTS_DISMISS_KEY = 'winmoding.recentsDismissed.v1';
  const readRecentsDismissed = () => { try { return JSON.parse(localStorage.getItem(RECENTS_DISMISS_KEY) || '{}') || {}; } catch { return {}; } };
  const quickPlayOk = (version) => {
    const parts = String(version || '').split('.');
    const major = Number(parts[0] || 0);
    const minor = Number(parts[1] || 0);
    return major > 1 || (major === 1 && minor >= 20);
  };
  api.recents = api.recents || {};
  api.recents.worlds = async (sourceInstances) => {
    try {
      // The home screen already has the instance list: reuse it instead of asking
      // the backend for a second full overview right after start-up.
      const rows = Array.isArray(sourceInstances)
        ? sourceInstances.map((i) => ({
            id: i.id,
            name: i.name,
            icon: i.icon || null,
            loader: i.loader || 'vanilla',
            gameVersion: i.mcVersion || i.gameVersion || '',
          }))
        : ((await invoke('wm_overview')) || []);
      const dismissed = readRecentsDismissed();
      // Sizes are not shown in the "recent worlds" list, so skip walking every
      // save folder on disk; all instances are asked in parallel.
      const groups = await Promise.all(rows.map(async (r) => {
        let worlds = [];
        try { worlds = (await invoke('wm_instance_worlds', { id: r.id, sizes: false })) || []; } catch { worlds = []; }
        return worlds
          .filter((w) => !dismissed['world:' + r.id + ':' + w.name])
          .map((w) => {
            const modified = Number(w.modified || 0) * 1000;
            return {
              kind: 'world', instanceId: r.id, instanceName: r.name, instanceIcon: r.icon || null,
              instanceLoader: String(r.loader || 'vanilla').toLowerCase(), instanceMcVersion: r.gameVersion || '',
              folderName: w.name, levelName: w.name, icon: w.icon || null,
              lastPlayed: modified, mtime: modified, size: Number(w.size || 0),
              canQuickPlay: quickPlayOk(r.gameVersion),
            };
          });
      }));
      const out = groups.flat();
      out.sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
      return { ok: true, items: out.slice(0, 12) };
    } catch (e) { return { ok: false, items: [], error: errText(e) }; }
  };
  api.recents.servers = async () => ({ ok: true, items: [] });
  api.recents.dismiss = async (kind, instanceId, itemKey) => {
    const dismissed = readRecentsDismissed();
    dismissed[String(kind) + ':' + String(instanceId) + ':' + String(itemKey)] = Date.now();
    try { localStorage.setItem(RECENTS_DISMISS_KEY, JSON.stringify(dismissed)); } catch { /* ignore */ }
    return { ok: true };
  };

  // Player head (real skin face) for the account avatar; empty string when not available.
  api.auth.face = async (username, uuid) => {
    try { return await invoke('player_face', { username: String(username || ''), uuid: uuid || null }) || ''; }
    catch { return ''; }
  };

  const reportedExits = new Set();
  const rawListen = (name, handler) => {
    if (!T?.transformCallback) return Promise.resolve(() => {});
    const cb = T.transformCallback((event) => {
      try { handler(event && event.payload); } catch {}
    });
    return invoke('plugin:event|listen', { event: name, target: { kind: 'Any' }, handler: cb })
      .then((id) => async () => {
        try {
          window.__TAURI_EVENT_PLUGIN_INTERNALS__?.unregisterListener?.(name, id);
          await invoke('plugin:event|unlisten', { event: name, eventId: id });
        } catch {}
        try { T.unregisterCallback?.(cb); } catch {}
      })
      .catch(() => () => {});
  };

  api.settings.get = async () => {
    const s = await invoke('get_launcher_settings');
    const pickJava = (v) => (typeof v === 'string' ? v : (v && typeof v === 'object' ? v.path : null));
    const javaPaths = s?.javaPaths && typeof s.javaPaths === 'object' ? s.javaPaths : {};
    const javaPath = pickJava(javaPaths.default) || Object.values(javaPaths).map(pickJava).find(Boolean) || null;
    return {
      theme: 'winmoding',
      accentColor: 'green',
      accentCustom: '#2fa86b',
      uiMode: 'old',
      avatarMode: 'skin',
      interfaceStyle: 'liquid',
      animations: true,
      homeLayoutChosen: false,
      homeLayout: 'library',
      glassOpacity: 50,
      glassBlur: 50,
      bgDim: 50,
      bgBlur: 0,
      uiScale: 100,
      density: 'normal',
      language: 'ru',
      keybindings: {},
      pinned: [],
      folders: [],
      sections: [],
      autoUpdates: false,
      telemetry: false,
      ...readUiPrefs(),
      maxMemoryMb: Number(s?.memoryMax || 4096),
      javaPath: javaPath || '',
      javaArgs: Array.isArray(s?.extraLaunchArgs) ? s.extraLaunchArgs.join(' ') : '',
      discordPresence: s?.discordRpc !== false,
      discordRpc: s?.discordRpc !== false,
      screenshotKey: s?.screenshotKey || 'F2',
    };
  };

  // Keep the Rust settings in step with the Settings page: global Java path,
  // extra JVM flags, memory, Discord RPC and the screenshot key really apply
  // to launched games (the localStorage copy alone is only for UI preferences).
  api.settings.set = async (patch) => {
    const p = patch && patch.key && patch.value !== undefined ? { [patch.key]: patch.value } : (patch || {});
    saveUiPrefs(p);
    const s = await invoke('get_launcher_settings');
    if (p.maxMemoryMb || p.memoryMax) {
      const next = Number(p.maxMemoryMb || p.memoryMax);
      if (Number.isFinite(next) && next >= 512) s.memoryMax = next;
    }
    const discord = p.discordPresence !== undefined ? p.discordPresence : p.discordRpc;
    if (discord !== undefined) s.discordRpc = !!discord;
    if (p.screenshotKey) s.screenshotKey = String(p.screenshotKey);
    if (p.javaPath !== undefined) {
      const jp = String(p.javaPath || '').trim();
      if (!jp) {
        s.javaPaths = {};
      } else {
        let resolved = jp;
        let major = null;
        try {
          const list = (await invoke('detect_java')) || [];
          const low = jp.toLowerCase();
          const hit = list.find((j) => String(j.path || '').toLowerCase() === low)
            || list.find((j) => String(j.path || '').toLowerCase().endsWith('\\' + low) || String(j.path || '').toLowerCase().endsWith('/' + low))
            || ((low === 'java' || low === 'javaw' || low === 'javaw.exe') ? list[0] : null);
          if (hit) { resolved = String(hit.path || jp); major = Number(hit.major) || null; }
        } catch {}
        // "default" applies to every Java major version (see settings::java_path_for).
        const javaPaths = { default: { path: resolved } };
        if (major) javaPaths[String(major)] = { path: resolved };
        s.javaPaths = javaPaths;
      }
    }
    if (p.javaArgs !== undefined) s.extraLaunchArgs = splitArgsText(p.javaArgs);
    await invoke('set_launcher_settings', { settings: s });
    return { ok: true };
  };

  api.system = api.system || {};
  api.system.appDirectory = () => invoke('app_directory').catch(() => '');
  api.system.openPath = (p) => invoke('open_external', { url: String(p || '') }).catch(() => {});

  // One Tauri call with cached icon data URLs instead of N calls per instance.
  api.instances.list = async () => {
    let rows;
    try {
      rows = (await invoke('wm_overview')) || [];
    } catch {
      cachedInstances = (await invoke('list_instances')) || [];
      return Promise.all(cachedInstances.map(mapInstance));
    }
    cachedInstances = rows.map((r) => ({
      id: r.id, name: r.name, gameVersion: r.gameVersion, loader: r.loader, loaderVersion: r.loaderVersion,
    }));
    const now = Date.now();
    const list = [];
    for (const r of rows) {
      const base = wmMeta(r);
      const id = String(r.id);
      const running = !!r.running;
      let active = activeSessions.get(id);
      // 1) A session that was still open when the launcher closed. If the game is running,
      // keep counting from its original start; if it already exited, close it at the last
      // known activity (latest.log mtime) or the last time the launcher saw it running.
      if (active && active.restored) {
        active.restored = false;
        if (!running) {
          let endAt = Number(active.lastSeen) || now;
          try {
            const logged = Number(await invoke('instance_last_activity', { id }));
            if (logged > endAt) endAt = logged;
          } catch {}
          finishSession(id, Math.min(now, Math.max(Number(active.lastSeen) || 0, endAt)));
          active = null;
        } else {
          active.adopted = true;
        }
      }
      // 2) A game that survived a launcher restart (or was started outside the launcher):
      // adopt it with the real process start time instead of "now".
      if (running && !active && !reportedExits.has(id)) {
        let startAt = now;
        try {
          const since = Number(await invoke('instance_running_since', { id }));
          if (since > 0 && since <= now) startAt = since;
        } catch {}
        startSession(id, null, startAt, { adopted: true });
        active = activeSessions.get(id);
      }
      // 3) The game process ended: persist the session and close it.
      if (!running && active) {
        finishSession(id);
        active = null;
      }
      if (active && running) touchSession(active, now);
      // Session ledger is the single source of truth for every screen.
      let completedMs = sessionLedgerTotalMs(id);
      if (!active && !running) {
        completedMs = reconcileInstanceLedger(id, base.totalPlaytimeMs, base.lastPlayed);
      }
      const liveMs = active ? Math.max(0, now - Number(active.start || now)) : 0;
      const totalPlaytimeMs = completedMs + liveMs;
      const lastSessionEnd = latestSessionEnd(id);
      list.push({
        id: r.id,
        name: r.name,
        loader: String(r.loader || 'vanilla').toLowerCase(),
        mcVersion: r.gameVersion,
        loaderVersion: r.loaderVersion || null,
        javaMajor: null,
        icon: r.icon || null,
        iconLayers: null,
        ...base,
        totalPlaytimeMs,
        playtime: Math.floor(totalPlaytimeMs / 1000),
        lastPlayed: active ? Number(active.start) : (lastSessionEnd || base.lastPlayed),
        createdAt: 0,
        modCount: 0,
        sizeMb: 0,
        running: running || !!active,
      });
    }
    const rowIds = new Set(rows.map((r) => String(r.id)));
    for (const staleId of [...activeSessions.keys()]) {
      if (!rowIds.has(staleId)) {
        activeSessions.delete(staleId);
        dropOpenSession(staleId);
      }
    }
    return list;
  };
  api.instances.runningIds = async () => {
    try {
      const rows = (await invoke('wm_overview')) || [];
      return [...new Set(rows.filter((r) => r.running).map((r) => r.id))];
    } catch {
      const ids = cachedInstances.length ? cachedInstances : ((await invoke('list_instances')) || []);
      const set = new Set();
      for (const r of ids) {
        if (await invoke('instance_is_running', { id: r.id }).catch(() => false)) set.add(r.id);
      }
      return [...set];
    }
  };
  api.instances.isRunning = (id) => invoke('instance_is_running', { id: String(id) }).catch(() => false);
  // Account windows that are live right now for this profile, and stopping one of them.
  api.instances.runningAccounts = (id) => invoke('instance_running_accounts', { instanceId: String(id) }).catch(() => []);
  api.instances.stopLaunch = (id, launchId) => invoke('stop_game_launch', { instanceId: String(id), launchId: String(launchId) }).catch(() => false);

  // Visuals (мод Millida): перед запуском кладём config/millida-preset.json, если выбор ещё не передан.
  const VISUALS_PRESET_KEY = 'winmoding.visualsPreset.v1';
  async function deliverVisualsPreset(instanceId) {
    try {
      const all = JSON.parse(localStorage.getItem(VISUALS_PRESET_KEY) || '{}');
      const rec = all[String(instanceId)];
      if (!rec || !rec.preset || !rec.pending) return;
      if (!/^(pvp189|crystals|anarchy)$/.test(String(rec.preset))) return;
      // Наборы визуалов читает мод Millida: без установленного мода файл не сработает.
      // Сначала убеждаемся, что jar установлен и актуален; иначе выбор остаётся pending до следующего запуска.
      let modReady = false;
      try {
        const mod = await api.millidaMod.status(instanceId);
        if (mod && mod.ok && mod.supported) {
          if (mod.fresh) modReady = true;
          else {
            const installed = await api.millidaMod.install(instanceId);
            modReady = !!(installed && installed.ok && installed.fresh);
          }
        }
      } catch { modReady = false; }
      if (!modReady) return;
      const dir = String(await invoke('instance_full_path', { id: String(instanceId) })).split(String.fromCharCode(92)).join('/').replace(/[/]+$/, '');
      await invoke('wm_write_text_file', { path: dir + '/config/millida-preset.json', content: JSON.stringify({ preset: String(rec.preset) }) });
      const fresh = JSON.parse(localStorage.getItem(VISUALS_PRESET_KEY) || '{}');
      if (fresh[String(instanceId)] && fresh[String(instanceId)].preset === rec.preset) {
        fresh[String(instanceId)].pending = false;
        localStorage.setItem(VISUALS_PRESET_KEY, JSON.stringify(fresh));
        try { window.dispatchEvent(new Event('winmoding:visuals-changed')); } catch {}
      }
    } catch { /* запись не должна мешать запуску; выбор останется до следующего запуска */ }
  }
  // Мод Millida (визуалы, скины, косметика): статус и установка официального jar с cdn.millida.net.
  api.millidaMod = api.millidaMod || {};
  api.millidaMod.status = async (id) => {
    try { return { ok: true, ...(await invoke('millida_mod_status', { instanceId: String(id) })) }; }
    catch (e) { return { ok: false, error: errText(e) }; }
  };
  api.millidaMod.install = async (id) => {
    try { return { ok: true, ...(await invoke('millida_mod_install', { instanceId: String(id) })) }; }
    catch (e) { return { ok: false, error: errText(e) }; }
  };
  const launchStarts = new Map();
  // Ручной вызов доставки визуалов (тот же путь, что и перед запуском) — для диагностики и тестов.
  api.visuals = api.visuals || {};
  api.visuals.deliver = (id) => deliverVisualsPreset(String(id));
  api.instances.runningStartTimes = () => {
    const out = Object.fromEntries(launchStarts);
    for (const [key, cur] of activeSessions) {
      if (cur && cur.start && !out[key]) out[key] = Number(cur.start);
    }
    return Promise.resolve(out);
  };
  api.instances.launch = async (id, opts, forceRestart) => {
    const key = String(id);
    reportedExits.delete(key);
    emit('instances.onProgress', { instanceId: key, stage: 'preparing' });
    const accounts = await loadAccounts().catch(() => []);
    const account = (opts?.accountId && accounts.find((a) => a.id === opts.accountId))
      || accounts.find((a) => a.isMain) || accounts[0] || null;
    const accountId = account?.id || opts?.accountId || null;
    if (!accountId) {
      emit('instances.onProgress', { instanceId: key, stage: 'error', error: 'Нет аккаунта' });
      return { ok: false, error: 'Нет аккаунта — добавьте его на странице «Аккаунты»' };
    }
    try {
      const [settings, options] = await Promise.all([
        invoke('get_launcher_settings').catch(() => ({})),
        invoke('instance_options', { id: key }).catch(() => ({})),
      ]);
      const xmx = Number(opts?.xmxMb || options?.memory?.maximum || options?.memory?.max || settings?.memoryMax || 0) || null;
      await deliverVisualsPreset(key);
      try { await restorePendingGameOptions(key); } catch { /* restore must never block launch */ }
      const receipt = await invoke('launch_game', {
        instanceId: key,
        accountId,
        xmxMb: xmx,
        server: opts?.server || null,
        world: opts?.world || null,
      });
      launchStarts.set(key, Date.now());
      startSession(key, account, Date.now());
      emit('instances.onProgress', { instanceId: key, stage: 'running' });
      watchGame(key);
      return { ok: true, launchId: receipt?.launchId || null };
    } catch (e) {
      const message = e && typeof e === 'object' && e.message ? String(e.message) : String(e);
      emit('instances.onProgress', { instanceId: key, stage: 'error', error: message });
      return { ok: false, error: message };
    }
  };
  api.instances.stop = async (id) => {
    const key = String(id);
    await invoke('stop_game', { instanceId: key });
    watchedGames.delete(key);
    reportedExits.add(key);
    finishSession(key);
    emit('instances.onExit', { instanceId: key, signal: 'stopped' });
    return { ok: true };
  };

  const crashFinding = (detail, exitCode = 1) => ({
    exitCode,
    reportPath: null,
    findings: [{
      id: 'winmoding-crash',
      title: 'Игра завершилась с ошибкой',
      detail: String(detail || 'Проверьте консоль сборки.'),
      action: 'openLog',
    }],
  });
  api.instances.getLastCrash = async (id) => {
    const options = await invoke('instance_options', { id: String(id) }).catch(() => ({}));
    const summary = typeof options?.lastCrash === 'string' ? options.lastCrash.trim() : '';
    if (!summary) return null;
    const finding = crashFinding(summary.length > 1200 ? summary.slice(0, 1200) + '\n… (полный журнал доступен в консоли сборки)' : summary, '?');
    return finding;
  };
  api.instances.clearCrash = async (id) => {
    const options = await invoke('instance_options', { id: String(id) }).catch(() => ({}));
    if (options && typeof options === 'object') {
      delete options.lastCrash;
      await invoke('save_instance_options', { id: String(id), options }).catch(() => {});
    }
    return { ok: true };
  };
  api.instances.getLiveLog = async (id) => {
    const res = await invoke('logs_get_latest_log_cursor', { profilePath: String(id), cursor: 0 }).catch(() => null);
    // Every entry must end with a newline: the log buffer joins entries as-is and
    // LogTab splits the joined text by lines (otherwise the whole log is one line).
    const out = String(res?.output || '');
    if (!out) return [];
    const lines = out.split(/\r?\n/);
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines.map((l) => l + '\n');
  };
  api.instances.listLogFiles = async (id) => {
    const files = await invoke('logs_get_logs', { profilePath: String(id) }).catch(() => []);
    return (files || []).map((f) => ({ name: f.filename, filename: f.filename, size: (f.stdout || '').length }));
  };
  api.instances.readLogFile = async (id, filename) => {
    const text = await invoke('logs_get_output_by_filename', { profilePath: String(id), filename: String(filename) }).catch(() => '');
    return { ok: true, text: String(text || '') };
  };
  api.instances.repair = async (id) => {
    const key = String(id);
    try {
      const rows = (await invoke('list_instances').catch(() => [])) || [];
      const rec = cachedInstances.find((r) => r.id === key) || rows.find((r) => r.id === key);
      if (!rec) return { ok: false, error: 'Сборка не найдена' };
      await invoke('install_game', { versionId: String(rec.gameVersion || rec.game_version || '') });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e?.message || String(e) };
    }
  };

  const loaderVersions = (loader) => async (mcVersion) => {
    const rows = await invoke('wm_loader_choices', { loader, minecraftVersion: String(mcVersion || '') });
    return (rows || []).map((x) => ({ stable: true, loaderVersion: x.version, loader: x.loader || loader }));
  };
  api.mc.fabricLoaders = loaderVersions('fabric');
  api.mc.quiltLoaders = loaderVersions('quilt');
  api.mc.forgeLoaders = loaderVersions('forge');
  api.mc.neoforgeLoaders = loaderVersions('neoforge');

  let skinFiles = new Map();
  const prettySkinName = (name) => {
    const s = String(name || '').trim();
    if (!s) return 'Скин';
    if (/^ms-[0-9a-f-]{6,}$/i.test(s)) return 'Скин Microsoft';
    return s;
  };
  const mapSkin = (s) => ({ id: s.name, name: prettySkinName(s.name), rawName: s.name, variant: s.slim ? 'slim' : 'classic', dataUrl: s.data || null, file: s.file });
  const rememberSkins = (list) => { skinFiles = new Map((list || []).map((s) => [s.name, s.file])); return (list || []).map(mapSkin); };
  api.skins.list = async () => rememberSkins(await invoke('list_skins').catch(() => []));
  api.skins.addFromFile = async (name, dataUrl, variant) => {
    try {
      const cleanName = String(name || 'skin').trim() || 'skin';
      const list = await invoke('save_skin', { name: cleanName, data: String(dataUrl), slim: variant === 'slim' });
      const mapped = rememberSkins(list);
      return { ok: true, skin: mapped.find((s) => s.rawName === cleanName || s.id === cleanName) || mapped[0] || null, skins: mapped };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.skins.fetchPlayer = async (nickname) => {
    try {
      const res = await invoke('fetch_player_skin', { nickname: String(nickname || '').trim() });
      return { ok: true, name: res?.name || String(nickname || ''), uuid: res?.uuid || '', data: res?.data || '', skinUrl: res?.skinUrl || '' };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.skins.delete = async (id) => {
    try {
      const file = skinFiles.get(id) || id;
      const list = await invoke('delete_skin', { file });
      rememberSkins(list);
      return { ok: true };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.skins.setVariant = async (id, variant) => {
    try {
      const file = skinFiles.get(id) || id;
      const list = await invoke('set_skin_slim', { file, slim: variant === 'slim' });
      rememberSkins(list);
      return { ok: true };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.skins.msProfile = async (accountId) => {
    try { return await invoke('ms_skin_profile', { accountId: String(accountId) }); }
    catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.skins.applyMs = async (accountId, dataUrl, variant) => {
    try {
      const res = await invoke('ms_apply_skin', { accountId: String(accountId), data: String(dataUrl || ''), slim: variant === 'slim' });
      return { ok: true, result: res };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };
  api.skins.resetMs = async (accountId) => {
    try { await invoke('ms_reset_skin', { accountId: String(accountId) }); return { ok: true }; }
    catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };

  // Live logs and crash events from the Rust game watcher.
  void rawListen('game-log', (p) => {
    if (!p || !p.instanceId) return;
    const raw = String(p.line || '');
    emit('instances.onLog', { instanceId: String(p.instanceId), line: raw.endsWith('\n') ? raw : raw + '\n' });
  });
  void rawListen('process', (p) => {
    const id = p?.uuid || p?.profilePathId || p?.instanceId;
    if (!id) return;
    const key = String(id);
    if (p.event === 'crashed') {
      const alreadyExited = reportedExits.has(key);
      reportedExits.add(key);
      finishSession(key);
      emit('instances.onCrash', { instanceId: key, analysis: crashFinding(p.message, 1) });
      if (!alreadyExited) emit('instances.onExit', { instanceId: key, code: 1 });
    } else if (p.event === 'finished') {
      if (reportedExits.has(key)) return;
      reportedExits.add(key);
      finishSession(key);
      emit('instances.onExit', { instanceId: key, code: 0 });
    }
  });

  window.api = api;

  // Tauri drag regions (desktop shell uses -webkit-app-region which WebView2 ignores).
  const markDrag = () => {
    for (const sel of ['.titlebar-brand', '.titlebar-title', '.bg-scene']) {
      for (const el of document.querySelectorAll(sel)) {
        if (!el.hasAttribute('data-tauri-drag-region')) el.setAttribute('data-tauri-drag-region', '');
      }
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', markDrag);
  else markDrag();
  new MutationObserver(markDrag).observe(document.documentElement, { childList: true, subtree: true });
})();
