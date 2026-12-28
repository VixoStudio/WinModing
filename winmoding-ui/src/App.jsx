import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import TitleBar from './components/TitleBar.jsx';
import Sidebar from './components/Sidebar.jsx';
import Home from './pages/Home.jsx';
import Library from './pages/Library.jsx';
import Instance from './pages/Instance.jsx';
import Accounts from './pages/Accounts.jsx';
import { setBackgroundSaver, setFrameCap } from './utils/backgroundSaver.js';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import LoadingScreen from './components/LoadingScreen.jsx';
import { applyAppearance, uiZoomFactor } from './utils/theme.js';
import { matchesBinding, DEFAULT_KEYBINDINGS } from './utils/keybind.js';
import CommandPalette from './components/CommandPalette.jsx';
import { usePresence } from './utils/usePresence.js';
import DialogHost from './components/DialogHost.jsx';
import VisualsPickerHost from './components/VisualsPicker.jsx';
import InterfaceChoice from './components/InterfaceChoice.jsx';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { wmConfirm, wmAlert } from './utils/dialog.js';

// Pages that are not needed at the moment the window opens are loaded when first visited (smaller first load, less memory at start).
// Home, Library and Instance stay in the main bundle: they are what most people see right away.
// A piece that cannot be read right now (the file is being replaced, a disk or antivirus hiccup) is asked for again a few times; when
// it still fails, the window reloads itself once instead of staying on "Что-то пошло не так" (a failed lazy page is never retried by React).
function lazyPage(load) {
  return lazy(async () => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await load();
      } catch (err) {
        if (attempt < 2) { await new Promise((r) => setTimeout(r, 400 * (attempt + 1))); continue; }
        let recent = false;
        try { recent = Date.now() - Number(sessionStorage.getItem('winmoding.chunkReload') || 0) < 30000; } catch { /* no storage */ }
        if (!recent) {
          try { sessionStorage.setItem('winmoding.chunkReload', String(Date.now())); } catch { /* no storage */ }
          window.location.reload();
          return new Promise(() => {}); // the window is reloading
        }
        throw err;
      }
    }
  });
}
const Search = lazyPage(() => import('./pages/Search.jsx'));
const Settings = lazyPage(() => import('./pages/Settings.jsx'));
const Skins = lazyPage(() => import('./pages/Skins.jsx'));
const Screenshots = lazyPage(() => import('./pages/Screenshots.jsx'));
const Stats = lazyPage(() => import('./pages/Stats.jsx'));
const Modrinth = lazyPage(() => import('./pages/Modrinth.jsx'));
const ProjectPage = lazyPage(() => import('./components/ProjectPage.jsx'));
// The two alternative home screens carry their own heavy parts (the 3D character
// viewer is three.js), so they load on demand only when chosen in Interface settings.
const HomePlay = lazyPage(() => import('./pages/HomePlay.jsx'));
const HomeLegacy = lazyPage(() => import('./pages/HomeLegacy.jsx'));

// An install call that throws (instead of answering { ok: false }) would leave its card
// "downloading" forever and the same pack impossible to start again — turn it into an error result.
async function runInstallCall(fn) {
  try {
    return await fn();
  } catch (err) {
    return { ok: false, error: String(err?.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') };
  }
}

const PAGE_TITLES = {
  home: 'Главная', search: 'Поиск', modrinth: 'Modrinth', library: 'Библиотека', settings: 'Настройки', skins: 'Скины', screenshots: 'Галерея', project: 'Проект', schematics: 'Схематики', stats: 'Статистика',
};

export default function App() {
  const [history, setHistory] = useState([{ page: 'home', params: {} }]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [instances, setInstances] = useState([]);
  const [account, setAccount] = useState(null);
  const [runningIds, setRunningIds] = useState(new Set());
  const [preparingIds, setPreparingIds] = useState(new Set());
  const [crashedIds, setCrashedIds] = useState(new Set());
  const [launchProgress, setLaunchProgress] = useState({}); // instanceId -> latest launch:progress
  const installStarted = useRef(new Set()); // keys of installs already kicked off (guards against a double click)
  const importQueue = useRef(Promise.resolve()); // launcher imports run one after another
  const cancelledQueued = useRef(new Set()); // ids of queued imports cancelled before they started
  const [installs, setInstalls] = useState([]); // modpack downloads running in the background (survive leaving the project page)
  const scrollByIndex = useRef({}); // main-content scroll position per history entry
  const [searchVisited, setSearchVisited] = useState(false); // keep the Search page alive (hidden) while a project is open
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settings, setSettings] = useState(null);
  const [dataReady, setDataReady] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false); // the in-instance mod finder
  const [accountsOpen, setAccountsOpen] = useState(false);
  // Smooth, GPU-friendly transitions between pages and lists (AutoAnimate flips elements instead of jerky keyframes).
  const [contentAnimRef] = useAutoAnimate({ duration: 260, easing: 'cubic-bezier(.22, 1, .36, 1)' });

  const current = history[historyIndex];
  usePresence({ page: current.page, projectOpen: current.page === 'project', finderOpen: finderOpen && current.page === 'instance' });

  useEffect(() => {
    Promise.all([
      window.api.instances.list().then((list) => {
        setInstances(list);
        // The overview already reports which profiles are running — reuse it
        // instead of asking for a second overview at start-up.
        setRunningIds(new Set(list.filter((i) => i.running).map((i) => i.id)));
      }),
      window.api.auth.getAccount().then(setAccount),
      window.api.settings.get().then(setSettings),
    ]).catch(() => { /* a failed read must not leave the splash screen up forever */ }).then(() => setDataReady(true));
    const onInstancesChanged = () => { window.api.instances.list().then(setInstances).catch(() => {}); };
    window.addEventListener('winmoding:instances-changed', onInstancesChanged);
    return () => window.removeEventListener('winmoding:instances-changed', onInstancesChanged);
  }, []);

  const refreshAll = useCallback(async () => {
    const [inst, acc, s] = await Promise.allSettled([
      window.api.instances.list(),
      window.api.auth.getAccount(),
      window.api.settings.get(),
    ]);
    if (inst.status === 'fulfilled') {
      setInstances(inst.value);
      setRunningIds(new Set(inst.value.filter((i) => i.running).map((i) => i.id)));
    }
    if (acc.status === 'fulfilled') setAccount(acc.value);
    if (s.status === 'fulfilled') setSettings(s.value);
    window.dispatchEvent(new CustomEvent('winmoding:refresh'));
  }, []);

  // Launch state lives here (not in the instance page) so library cards
  // stay accurate no matter which page a game was started or closed from.
  useEffect(() => {
    const setIn = (setter, id, on) => setter((prev) => {
      if (prev.has(id) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(id); else next.delete(id);
      return next;
    });
    // Playtime and "last played" are written by the main process when a
    // session ends (and at launch), so pull the fresh list to keep cards,
    // the instance page and the statistics in sync.
    const refreshInstances = () => window.api.instances.list().then(setInstances);
    const clearProgress = (id) => setLaunchProgress((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    const offProgress = window.api.instances.onProgress((p) => {
      if (p.stage === 'running') {
        setIn(setPreparingIds, p.instanceId, false);
        setIn(setRunningIds, p.instanceId, true);
        clearProgress(p.instanceId);
        refreshInstances();
      } else if (p.stage === 'error') {
        setIn(setPreparingIds, p.instanceId, false);
        clearProgress(p.instanceId);
      } else {
        setIn(setPreparingIds, p.instanceId, true);
        setIn(setCrashedIds, p.instanceId, false);
        setLaunchProgress((prev) => ({ ...prev, [p.instanceId]: p }));
      }
    });
    const offExit = window.api.instances.onExit((p) => {
      setIn(setPreparingIds, p.instanceId, false);
      setIn(setRunningIds, p.instanceId, false);
      clearProgress(p.instanceId);
      refreshInstances();
    });
    const offCrash = window.api.instances.onCrash((p) => setIn(setCrashedIds, p.instanceId, true));
    return () => { offProgress(); offExit(); offCrash(); };
  }, []);

  // While a game is running, refresh instances every second so playtime ticks live everywhere.
  const runningCount = runningIds.size;
  useEffect(() => {
    if (!runningCount) return undefined;
    const timer = setInterval(() => {
      window.api.instances.list().then((list) => {
        setInstances(list);
        // Keeps adopted games (started before a launcher restart) and closed windows in sync.
        setRunningIds((prev) => {
          const next = new Set(list.filter((i) => i.running).map((i) => i.id));
          if (next.size === prev.size && [...next].every((id) => prev.has(id))) return prev;
          return next;
        });
      }).catch(() => {});
    }, 1000);
    return () => clearInterval(timer);
  }, [runningCount]);

  // Quick-launch from the Windows taskbar jump list: either the launcher was
  // already running (event) or was just started by it (pending id, picked up
  // once the instance list has loaded).
  const playRef = useRef(null);
  useEffect(() => {
    const off = window.api.app.onLaunchRequest(({ instanceId }) => playRef.current?.(instanceId));
    return off;
  }, []);
  useEffect(() => {
    if (!dataReady) return;
    window.api.app.takePendingLaunch().then((id) => { if (id) playRef.current?.(id); });
  }, [dataReady]);

  async function playInstance(id, opts = null) {
    // From a running profile's tile/launcher: jump to the profile page and open
    // the account picker so another account can be started next to the live game.
    if (opts && opts.openAccounts) { navigate('instance', { id, openAccounts: true }); return; }
    if (!account) { await wmAlert('Сначала войдите в аккаунт (Настройки или иконка аккаунта в боковой панели).'); return; }
    let res = await runInstallCall(() => window.api.instances.launch(id, null, false));
    if (!res.ok && res.error === 'Already running'
      && await wmConfirm('Сборка числится запущенной, хотя окна игры может уже не быть. Перезапустить принудительно?')) {
      res = await runInstallCall(() => window.api.instances.launch(id, null, true));
    }
    if (res.alreadyStarting) return; // a launch of this instance is already in progress
    if (!res.ok) {
      if (res.error !== 'Already running') await wmAlert(`Не удалось запустить: ${res.error}`);
      setPreparingIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
      return;
    }
    setRunningIds((prev) => new Set(prev).add(id));
  }

  playRef.current = playInstance;

  function stopInstance(id) {
    window.api.instances.stop(id);
  }

  const tileProps = {
    settings,
    runningIds,
    preparingIds,
    crashedIds,
    launchProgress,
    installs,
    onDismissInstall: dismissInstall,
    onControlInstall: controlInstall,
    onPlayInstance: playInstance,
    onStopInstance: stopInstance,
    onImportPackFile: startPackFileImport,
    onImportInstance: startLauncherImport,
  };

  // «Схематики» — незавершённый раздел, он убран из интерфейса и командной
  // палитры. Если страница открыта по старой ссылке/из истории — возвращаем на главную.
  useEffect(() => {
    if (current.page === 'schematics') navigate('home');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current.page]);

  const showSearchPage = settings?.showSearchPage !== false;
  useEffect(() => {
    if (settings && settings.showSearchPage === false && current.page === 'search') navigate('home');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.showSearchPage]);

  const showStatsTab = settings?.showStatsTab !== false;
  useEffect(() => {
    if (settings && settings.showStatsTab === false && current.page === 'stats') navigate('home');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.showStatsTab]);

  useEffect(() => {
    document.documentElement.dataset.reduceMotion = settings?.reduceMotion ? 'true' : 'false';
  }, [settings?.reduceMotion]);

  // Лаунчер не на переднем плане: анимации, 3D и стекло стоят (Настройки → «Экономить ресурсы в фоне»)
  useEffect(() => { setBackgroundSaver(settings?.pauseInBackground !== false); }, [settings?.pauseInBackground]);
  useEffect(() => { setFrameCap(settings?.animationFps || 0); }, [settings?.animationFps]);

  // Eternych the worm instead of progress bars. Also remembered locally, so the
  // loading screen (which shows before settings arrive) already knows (see main.jsx).
  useEffect(() => {
    if (!settings) return;
    const on = !!settings.wormProgress;
    document.documentElement.dataset.worm = on ? 'true' : 'false';
    try { localStorage.setItem('winmoding.worm', on ? '1' : '0'); } catch { /* storage unavailable — only the loading screen misses out */ }
  }, [settings?.wormProgress, !!settings]);

  // Appearance: theme, accent, glass, background picture, density, interface size (Настройки → Интерфейс → Оформление).
  const [bgUrl, setBgUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    let url = null;
    if (!settings?.bgFile) { setBgUrl(null); return undefined; }
    window.api.appearance.getBackground().then((res) => {
      if (!alive || !res?.ok) { if (alive) setBgUrl(null); return; }
      if (res.dataUrl) { url = res.dataUrl; setBgUrl(res.dataUrl); return; }
      if (res.data) {
        url = URL.createObjectURL(new Blob([res.data], { type: res.mime || 'image/png' }));
        setBgUrl(url);
      }
    }).catch(() => {});
    return () => { alive = false; if (url && url.startsWith('blob:')) URL.revokeObjectURL(url); };
  }, [settings?.bgFile]);
  useEffect(() => {
    if (!settings) return;
    applyAppearance(settings, bgUrl);
  }, [settings?.theme, settings?.accentColor, settings?.accentCustom, settings?.glassOpacity, settings?.glassBlur, settings?.uiMode,
    settings?.homeLayout, settings?.bgDim, settings?.bgBlur, settings?.density, bgUrl, !!settings]);
  useEffect(() => {
    if (settings) window.api.appearance.setZoom(uiZoomFactor(settings));
  }, [settings?.uiScale, !!settings]);

  // Command palette — default Ctrl+F, rebindable in Настройки → Горячие клавиши.
  useEffect(() => {
    const binding = settings?.keybindings?.commandPalette || DEFAULT_KEYBINDINGS.commandPalette;
    function onKeyDown(e) {
      if (!matchesBinding(e, binding)) return;
      // The file/screenshot editors have their own Ctrl+F (find in file) — leave it to them.
      // Пока открыто окно визуалов, палитра не нужна (она оказалась бы под ним и «съедала» Esc).
      if (document.querySelector('.shot-editor-overlay') || document.querySelector('.vp-overlay')) return;
      e.preventDefault();
      setPaletteOpen((v) => !v);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settings?.keybindings]);

  // Visual style: "classic" (the default look) or "liquid" (iOS-style glass).
  useEffect(() => {
    document.documentElement.dataset.style = settings?.interfaceStyle === 'classic' ? 'classic' : 'liquid';
  }, [settings?.interfaceStyle]);

  function saveScroll() {
    const el = document.querySelector('.main-content');
    if (el) scrollByIndex.current[historyIndex] = el.scrollTop;
  }

  // Each history entry remembers how far it was scrolled (new ones start at the top).
  useLayoutEffect(() => {
    const el = document.querySelector('.main-content');
    if (el) el.scrollTop = scrollByIndex.current[historyIndex] || 0;
  }, [historyIndex]);

  useEffect(() => { if (current.page === 'search') setSearchVisited(true); }, [current.page]);

  function navigate(page, params = {}) {
    if (page === 'premium' || page === 'myserver') return;
    saveScroll();
    const next = history.slice(0, historyIndex + 1);
    next.push({ page, params });
    setHistory(next);
    setHistoryIndex(next.length - 1);
  }

  function goBack() {
    if (historyIndex > 0) { saveScroll(); setHistoryIndex(historyIndex - 1); }
  }
  function goForward() {
    if (historyIndex < history.length - 1) { saveScroll(); setHistoryIndex(historyIndex + 1); }
  }

  // ---- background modpack installs -------------------------------------------
  // The download itself runs in the main process; here we only track it, so it
  // keeps showing (library card, title bar) and finishes into the library no
  // matter which page the user is on.
  useEffect(() => {
    const onProgress = (p) => {
      if (!p?.installId) return;
      // A new stage starts its counters from zero — "files 3/120" must not
      // inherit the byte totals of the stage before it.
      setInstalls((prev) => prev.map((i) => (i.id === p.installId
        ? {
          ...i,
          stage: p.stage,
          completed: p.completed ?? (i.stage === p.stage ? i.completed : 0),
          total: p.total ?? (i.stage === p.stage ? i.total : 0),
        }
        : i)));
    };
    const offs = [
      window.api.modrinth.onInstallProgress(onProgress),
      window.api.curseforge.onInstallProgress(onProgress),
      window.api.importers.onImportProgress(onProgress),
      window.api.instances.onImportProgress(onProgress),
    ];
    return () => offs.forEach((off) => off?.());
  }, []);

  async function startModpackInstall({ platform, project, version, title, icon }) {
    const key = `${platform}:${platform === 'modrinth' ? project.id : project.project_id}`;
    if (installStarted.current.has(key)) return { ok: false, error: 'Эта сборка уже скачивается' };
    installStarted.current.add(key);
    const id = `${key}:${Date.now()}`;
    setInstalls((prev) => [...prev.filter((i) => i.key !== key), {
      id, key, title, icon, stage: 'download-pack', completed: 0, total: 0, status: 'running',
    }]);
    const res = await runInstallCall(() => window.api[platform].installModpack(project, version, id));
    installStarted.current.delete(key);
    if (res.ok) {
      setInstances((prev) => [res.instance, ...prev.filter((i) => i.id !== res.instance.id)]);
      setInstalls((prev) => prev.filter((i) => i.id !== id));
    } else if (res.cancelled) {
      setInstalls((prev) => prev.filter((i) => i.id !== id)); // cancelled on purpose: nothing to report
    } else {
      setInstalls((prev) => prev.map((i) => (i.id === id ? { ...i, status: 'error', error: res.error } : i)));
    }
    return res;
  }

  // A modpack file (.mrpack / CurseForge .zip) picked from disk: same card,
  // title-bar progress and pause/cancel as a Modrinth or CurseForge download.
  async function startPackFileImport({ filePath, title }) {
    const key = `file:${filePath}`;
    if (installStarted.current.has(key)) return { ok: false, error: 'Этот файл уже импортируется' };
    installStarted.current.add(key);
    const id = `${key}:${Date.now()}`;
    setInstalls((prev) => [...prev.filter((i) => i.key !== key), {
      id, key, title, icon: null, stage: 'extract-overrides', completed: 0, total: 0, status: 'running',
    }]);
    const res = await runInstallCall(() => window.api.instances.importPackFile(filePath, id));
    installStarted.current.delete(key);
    if (res.ok) {
      setInstances((prev) => [res.instance, ...prev.filter((i) => i.id !== res.instance.id)]);
      setInstalls((prev) => prev.filter((i) => i.id !== id));
    } else if (res.cancelled) {
      setInstalls((prev) => prev.filter((i) => i.id !== id));
    } else {
      setInstalls((prev) => prev.map((i) => (i.id === id ? { ...i, status: 'error', error: res.error } : i)));
    }
    return res;
  }

  // Copies one instance detected in another launcher (Prism/MultiMC,
  // ATLauncher) in as a new instance here — same background tracking as a
  // modpack download (pause/resume/cancel, survives leaving the page).
  async function startLauncherImport({
    launcherId, root, key, title, icon, mode,
  }) {
    const uniqueKey = `import:${launcherId}:${root}:${key}`;
    if (installStarted.current.has(uniqueKey)) return { ok: false, error: 'Эта сборка уже импортируется' };
    installStarted.current.add(uniqueKey);
    const id = `${uniqueKey}:${Date.now()}`;
    setInstalls((prev) => [...prev.filter((i) => i.key !== uniqueKey), {
      id, key: uniqueKey, title, icon, stage: 'queued', completed: 0, total: 0, status: 'running',
    }]);
    // One copy at a time: "Перенести все" can queue dozens of multi-GB
    // profiles, and copying them all in parallel would thrash the disk.
    const run = importQueue.current.then(() => (cancelledQueued.current.delete(id)
      ? { ok: false, cancelled: true }
      : runInstallCall(() => window.api.importers.import(launcherId, root, key, id, mode))));
    importQueue.current = run.catch(() => {});
    const res = await run;
    installStarted.current.delete(uniqueKey);
    if (res.ok) {
      setInstances((prev) => [res.instance, ...prev.filter((i) => i.id !== res.instance.id)]);
      setInstalls((prev) => prev.filter((i) => i.id !== id));
    } else if (res.cancelled) {
      setInstalls((prev) => prev.filter((i) => i.id !== id));
    } else {
      setInstalls((prev) => prev.map((i) => (i.id === id ? { ...i, status: 'error', error: res.error } : i)));
    }
    return res;
  }

  // Re-installs an already-installed Modrinth/CurseForge modpack in place to
  // its newest version. Uses the exact same tracking as a fresh install
  // (pause/resume/cancel, survives leaving the page) — just flagged so the
  // library grid doesn't also draw a "downloading" ghost card for an
  // instance that's already there.
  async function startPackUpdate(instance) {
    const key = `update:${instance.id}`;
    if (installStarted.current.has(key)) return { ok: false, error: 'Обновление уже идёт' };
    installStarted.current.add(key);
    const id = `${key}:${Date.now()}`;
    setInstalls((prev) => [...prev.filter((i) => i.key !== key), {
      id, key, title: instance.name, icon: instance.icon, stage: 'download-pack', completed: 0, total: 0, status: 'running', isPackUpdate: true, instanceId: instance.id,
    }]);
    const res = await runInstallCall(() => window.api.instances.updatePack(instance.id, id));
    installStarted.current.delete(key);
    if (res.ok) {
      setInstances((prev) => prev.map((i) => (i.id === res.instance.id ? res.instance : i)));
      setInstalls((prev) => prev.filter((i) => i.id !== id));
    } else if (res.cancelled) {
      setInstalls((prev) => prev.filter((i) => i.id !== id));
    } else {
      setInstalls((prev) => prev.map((i) => (i.id === id ? { ...i, status: 'error', error: res.error } : i)));
    }
    return res;
  }

  // Pause / resume / cancel a running download (the main process holds the switch).
  async function controlInstall(id, action) {
    // A queued import hasn't started in the main process yet, so there is
    // nothing there to pause or cancel — cancelling just drops it from the queue.
    if (installs.find((i) => i.id === id)?.stage === 'queued') {
      if (action === 'cancel') {
        cancelledQueued.current.add(id);
        setInstalls((prev) => prev.filter((i) => i.id !== id));
      }
      return;
    }
    const status = { pause: 'paused', resume: 'running', cancel: 'cancelling' }[action];
    const res = await window.api.installs.control(id, action).catch((e) => ({ ok: false, error: String(e) }));
    if (res?.ok) {
      setInstalls((prev) => prev.map((i) => (i.id === id ? { ...i, status } : i)));
    } else if (res && res.ok === false) {
      await wmAlert(res.error || 'Управление загрузкой пока недоступно.');
    }
  }

  function dismissInstall(id) {
    setInstalls((prev) => prev.filter((i) => i.id !== id));
  }
  function openInstance(id, quickPlay = null, openSettings = false, tab = null) {
    navigate('instance', { id, quickPlay, openSettings, tab });
  }

  function openProject(projectId, type, platform = 'modrinth') {
    navigate('project', { projectId, type, platform });
  }

  function handleInstanceCreated(instance) {
    setInstances((prev) => [instance, ...prev]);
    navigate('instance', { id: instance.id });
  }

  function handleInstanceDeleted(id) {
    setInstances((prev) => prev.filter((i) => i.id !== id));
    // Only bounce away if we were actually looking at the deleted instance's
    // own page — deleting from Home or the Library grid should leave you
    // right where you were.
    if (current.page === 'instance' && current.params.id === id) navigate('library');
  }

  // Bulk variants (library multi-select): update the list without jumping
  // to another page.
  function handleInstancesAdded(list) {
    setInstances((prev) => [...list, ...prev]);
  }

  function handleInstancesDeleted(ids) {
    const gone = new Set(ids);
    setInstances((prev) => prev.filter((i) => !gone.has(i.id)));
  }

  function handleInstanceRenamed(updated) {
    setInstances((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
  }

  const activeInstance = current.page === 'instance' ? instances.find((i) => i.id === current.params.id) : null;

  const title = useMemo(() => {
    if (current.page === 'instance') return activeInstance?.name || 'Сборка';
    return PAGE_TITLES[current.page] || '';
  }, [current, activeInstance]);

  const showApp = dataReady;
  const homeLayout = settings?.homeLayout === 'play' || settings?.homeLayout === 'legacy' ? settings.homeLayout : 'library';
  const gameHome = current.page === 'home' && homeLayout !== 'library';
  // «Игровой» и «Лаунчер» — самостоятельные полноэкранные интерфейсы: боковая
  // панель «Библиотеки» им не показывается ни на одной странице, включая настройки.
  const ownChrome = homeLayout !== 'library';

  function chooseInterface(id) {
    const next = { homeLayout: id, homeLayoutChosen: true };
    setSettings((prev) => ({ ...(prev || {}), ...next }));
    window.api.settings.set(next).catch(() => {});
  }

  return (
    <div className={`app-shell ${ownChrome ? 'no-sidebar' : ''}`}>
      {!showApp && <LoadingScreen />}
      {showApp && (
        <>
      {settings && settings.homeLayoutChosen !== true && (
        <InterfaceChoice onChoose={chooseInterface} />
      )}
      <div className="bg-scene" />
      <div className="bg-photo" />
      <TitleBar
        title={title}
        canGoBack={historyIndex > 0}
        canGoForward={historyIndex < history.length - 1}
        onBack={goBack}
        onForward={goForward}
        instances={instances}
        runningIds={runningIds}
        preparingIds={preparingIds}
        installs={installs}
        onDismissInstall={dismissInstall}
        onControlInstall={controlInstall}
        onOpenInstance={openInstance}
        onStopInstance={stopInstance}
        onRefresh={refreshAll}
        showPageClose={ownChrome && current.page !== 'home' && current.page !== 'settings'}
        onPageClose={() => navigate('home')}
        showQuickNav={ownChrome && current.page !== 'home' && current.page !== 'settings'}
        account={account}
        avatarMode={settings?.avatarMode || 'skin'}
        onOpenAccounts={() => setAccountsOpen(true)}
        onOpenSettings={() => navigate('settings')}
      />
      {!ownChrome && (
        <Sidebar page={current.page === 'project' ? 'search' : current.page} onNavigate={navigate} account={account} onOpenAccounts={() => setAccountsOpen(true)} showBuilderTools={false} showStats={showStatsTab} showSearch={showSearchPage} avatarMode={settings?.avatarMode || 'skin'} />
      )}
      <div className={`main-content ${gameHome ? (homeLayout === 'play' ? 'hp-main' : 'legacy-main') : ''}`} ref={contentAnimRef}>
      {/* Search keeps its own boundary and stays mounted (hidden) while a project is open, so its query/results survive going back. */}
      {showSearchPage && (searchVisited || current.page === 'search') && (
        <ErrorBoundary key="search-page">
          <Suspense fallback={null}>
            <div style={{ display: current.page === 'search' ? 'block' : 'none' }}>
              <Search onOpenProject={openProject} instances={instances} />
            </div>
          </Suspense>
        </ErrorBoundary>
      )}
      <ErrorBoundary key={`${current.page}:${current.params?.id || ''}`}>
        <Suspense fallback={null}>
        {current.page === 'home' && homeLayout === 'library' && (
          <Home
            {...tileProps}
            instances={instances}
            onOpenInstance={openInstance}
            onInstanceCreated={handleInstanceCreated}
            onInstanceUpdated={handleInstanceRenamed}
            onInstanceDeleted={handleInstanceDeleted}
            onOpenLibraryFolder={(folderId) => navigate('library', { folderId })}
          />
        )}
        {current.page === 'home' && homeLayout === 'play' && (
          <HomePlay
            {...tileProps}
            instances={instances}
            account={account}
            onNavigate={navigate}
            onOpenInstance={openInstance}
            onOpenAccounts={() => setAccountsOpen(true)}
            onInstanceCreated={handleInstanceCreated}
          />
        )}
        {current.page === 'home' && homeLayout === 'legacy' && (
          <HomeLegacy
            {...tileProps}
            instances={instances}
            account={account}
            onNavigate={navigate}
            onOpenInstance={openInstance}
            onOpenAccounts={() => setAccountsOpen(true)}
            onInstanceCreated={handleInstanceCreated}
          />
        )}
        {current.page === 'project' && (
          <ProjectPage
            key={`${current.params.platform}:${current.params.projectId}`}
            platform={current.params.platform}
            projectId={current.params.projectId}
            type={current.params.type}
            instances={instances}
            installs={installs}
            onControlInstall={controlInstall}
            onInstallModpack={startModpackInstall}
            onBack={goBack}
            onOpenInstance={openInstance}
          />
        )}
        {current.page === 'library' && (
          <Library
            key={current.params.folderId || 'root'}
            initialFolderId={current.params.folderId || null}
            {...tileProps}
            onInstancesAdded={handleInstancesAdded}
            onInstancesDeleted={handleInstancesDeleted}
            instances={instances}
            onOpenInstance={openInstance}
            onInstanceCreated={handleInstanceCreated}
            onInstanceUpdated={handleInstanceRenamed}
            onInstanceDeleted={handleInstanceDeleted}
            onImportInstance={startLauncherImport}
          />
        )}
        {current.page === 'instance' && activeInstance && (
          <Instance
            instance={activeInstance}
            account={account}
            onDeleted={handleInstanceDeleted}
            onRenamed={handleInstanceRenamed}
            onDuplicated={handleInstanceCreated}
            runningIds={runningIds}
            setRunningIds={setRunningIds}
            initialQuickPlay={current.params.quickPlay || null}
            initialShowSettings={current.params.openSettings || false}
            initialOpenAccounts={current.params.openAccounts || false}
            initialTab={current.params.tab || null}
            onFindingChange={setFinderOpen}
            packInstall={installs.find((i) => i.instanceId === activeInstance.id)}
            onControlInstall={controlInstall}
            onUpdatePack={startPackUpdate}
            onCrashDismiss={(id) => setCrashedIds((prev) => { const next = new Set(prev); next.delete(id); return next; })}
          />
        )}
        {current.page === 'settings' && (
          <Settings account={account} instances={instances} onAccountChange={setAccount} onSettingsChange={setSettings} onNavigate={navigate} onOpenAccounts={() => setAccountsOpen(true)} />
        )}
        {current.page === 'skins' && (
          <Skins account={account} onAccountChange={setAccount} />
        )}
        {current.page === 'screenshots' && <Screenshots />}
        {current.page === 'stats' && showStatsTab && <Stats instances={instances} onInstanceChanged={handleInstanceRenamed} />}
        {current.page === 'modrinth' && <Modrinth instances={instances} />}
        </Suspense>
      </ErrorBoundary>
      </div>

      {accountsOpen && (
        <Accounts account={account} onAccountChange={setAccount} onClose={() => setAccountsOpen(false)} />
      )}

      <DialogHost />
      <VisualsPickerHost instances={instances} onOpenInstance={(id) => openInstance(id)} />

      {paletteOpen && (
        <CommandPalette
          instances={instances}
          settings={settings}
          onNavigate={(page, params) => navigate(page, params)}
          onClose={() => setPaletteOpen(false)}
        />
      )}
        </>
      )}
    </div>
  );
}
