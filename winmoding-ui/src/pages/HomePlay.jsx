// «Игровой» главный экран (в духе Eternal Launcher, без рекламы и промо-блоков):
// ночная сцена на весь экран, ярлыки разделов слева, 3D-персонаж в центре,
// «Продолжить» справа и панель запуска выбранной сборки внизу.
import { useEffect, useMemo, useRef, useState } from 'react';
import { SkinViewer, IdleAnimation } from 'skinview3d';
import HeroScene from '../components/HeroScene.jsx';
import AccountFace from '../components/AccountFace.jsx';
import CreateInstanceModal from '../components/CreateInstanceModal.jsx';
import ImportPackButton from '../components/ImportPackButton.jsx';
import {
  PlayIcon, StopIcon, BoxIcon, GlobeIcon, ServerIcon, ChevronDownIcon, FolderIcon, TerminalIcon,
  PlusIcon, SettingsIcon, ShirtIcon, StarIcon, SearchIcon,
} from '../components/Icons.jsx';
import { openVisualsPicker } from '../utils/visualsPreset.js';
import { disposeViewer } from '../utils/disposeViewer.js';
import { detectVariant } from '../utils/skinVariant.js';
import { formatDuration, formatRelativeDate } from '../api/modrinth.js';
import { stageLabel, stagePercent } from '../utils/launchStages.js';
import libraryPng from '../assets/pixel/library.png';
import searchPng from '../assets/pixel/search.png';
import screenshotsPng from '../assets/pixel/screenshots.png';
import statsPng from '../assets/pixel/stats.png';
import newspaperPng from '../assets/pixel/newspaper.png';
import hangerPng from '../assets/pixel/hanger.png';
import settingsPng from '../assets/pixel/settings.png';
import './home-play.css';

const LAST_KEY = 'winmoding.homePlay.instance';

const DEFAULT_SKINS = Object.values(import.meta.glob('../../electron/assets/default-skins/*.png', { eager: true, query: '?url', import: 'default' }));

function defaultSkinForName(name) {
  if (!DEFAULT_SKINS.length) return null;
  let h = 0;
  const text = String(name || 'Player');
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return DEFAULT_SKINS[h % DEFAULT_SKINS.length];
}

// Кэш настоящего скина Microsoft: при следующем открытии/запуске персонаж
// сразу появляется в своём скине, без кадра со стандартным Стивом.
const SKIN_CACHE_KEY = 'winmoding.homeSkinCache.v1';
const memorySkinCache = new Map();
function readCachedSkin(key) {
  if (!key) return null;
  if (memorySkinCache.has(key)) return memorySkinCache.get(key);
  try {
    const all = JSON.parse(localStorage.getItem(SKIN_CACHE_KEY) || '{}') || {};
    const hit = all[key];
    if (hit?.url && hit?.variant) { memorySkinCache.set(key, hit); return hit; }
  } catch { /* storage unavailable */ }
  return null;
}
function writeCachedSkin(key, entry) {
  if (!key || !entry?.url) return;
  memorySkinCache.set(key, entry);
  try {
    const all = JSON.parse(localStorage.getItem(SKIN_CACHE_KEY) || '{}') || {};
    all[key] = entry;
    for (const k of Object.keys(all).slice(0, Math.max(0, Object.keys(all).length - 8))) delete all[k];
    localStorage.setItem(SKIN_CACHE_KEY, JSON.stringify(all));
  } catch { /* storage full/unavailable — memory cache still works */ }
}

function plural(n, one, few, many) {
  const n10 = Math.abs(n) % 10;
  const n100 = Math.abs(n) % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
  return many;
}

function greeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Доброе утро';
  if (h >= 12 && h < 18) return 'Добрый день';
  if (h >= 18 && h < 23) return 'Добрый вечер';
  return 'Доброй ночи';
}

function cap(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function describe(inst) {
  if (!inst) return '';
  if (inst.loader === 'horizon') return 'Rust · Horizon';
  const v = inst.mcVersion || inst.gameVersion || '';
  const loader = inst.loader && inst.loader !== 'vanilla' ? cap(inst.loader) : 'Vanilla';
  return v ? `${loader} ${v}` : loader;
}

function readLast() {
  try { return localStorage.getItem(LAST_KEY); } catch { return null; }
}
function writeLast(id) {
  try { localStorage.setItem(LAST_KEY, id); } catch { /* ignore */ }
}

function elapsed(ms) {
  if (!ms || ms < 0) return '';
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'меньше минуты';
  if (m < 60) return `${m} ${plural(m, 'минута', 'минуты', 'минут')}`;
  return `${Math.floor(m / 60)} ч ${String(m % 60).padStart(2, '0')} мин`;
}

// 3D-персонаж: скин аккаунта (надетый в гардеробе, скин Microsoft или стандартный по нику).
// Полотно показывается только после того, как нужный скин реально загружен в сцену:
// так в начале никогда не мелькает стандартный Стив, а для Microsoft используется кэш.
function HeroCharacter({ account, onOpenAccounts, onOpenSkins }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const viewerRef = useRef(null);
  const [skin, setSkin] = useState(null); // { url, variant } | null
  const [ready, setReady] = useState(false);
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    if (!canvasRef.current || !wrapRef.current) return undefined;
    const box = wrapRef.current.getBoundingClientRect();
    const viewer = new SkinViewer({
      canvas: canvasRef.current, width: Math.max(240, Math.round(box.width)), height: Math.max(320, Math.round(box.height)), fov: 38, zoom: 0.92,
    });
    viewer.controls.target.y = 1.95;
    viewer.camera.position.y += viewer.controls.target.y;
    viewer.controls.update();
    viewer.animation = new IdleAnimation();
    viewer.animation.speed = 0.5;
    viewer.controls.enableZoom = false;
    viewer.controls.enablePan = false;
    viewer.playerObject.rotation.y = -0.42;
    viewerRef.current = viewer;
    const ro = new ResizeObserver(() => {
      const r = wrapRef.current?.getBoundingClientRect();
      if (r && r.width > 50 && r.height > 50) viewer.setSize(Math.round(r.width), Math.round(r.height));
    });
    ro.observe(wrapRef.current);
    return () => { ro.disconnect(); disposeViewer(viewer); viewerRef.current = null; };
  }, []);

  // Разрешение скина. Для Microsoft: кэш (мгновенно) → свежий скин из профиля →
  // стандартный по нику только если профиль недоступен. Для остальных: надетый
  // в гардеробе → стандартный по нику. Стандартный скин не ставится «на секунду»
  // перед настоящим — он выбирается только как окончательный фолбэк.
  useEffect(() => {
    let alive = true;
    const msKey = account?.type === 'microsoft' && account?.name ? `ms:${String(account.id || account.name).toLowerCase()}` : null;

    async function withVariant(url, variant) {
      if (!url) return null;
      let v = variant;
      if (!v) { try { v = await detectVariant(url); } catch { v = 'classic'; } }
      return { url, variant: v === 'slim' ? 'slim' : 'classic' };
    }
    async function fallback() {
      let url = null;
      if (account) url = defaultSkinForName(account.name);
      else if (DEFAULT_SKINS.length) url = DEFAULT_SKINS[0];
      return withVariant(url, null);
    }
    function apply(next) {
      if (!alive) return;
      if (!next || !next.url) { setSkin(null); setEmpty(true); setReady(false); return; }
      setEmpty(false);
      setSkin((prev) => (prev && prev.url === next.url && prev.variant === next.variant ? prev : next));
    }

    async function resolve() {
      if (alive) setEmpty(false);
      const cached = msKey ? readCachedSkin(msKey) : null;
      if (cached) {
        apply({ url: cached.url, variant: cached.variant });
      } else if (alive) {
        // старый скин другого аккаунта не должен оставаться на экране, пока грузится новый
        setSkin(null);
      }

      let worn = null;
      if (account) {
        try { worn = await window.api.skins.worn?.(account); } catch { /* ignore */ }
      }
      if (!alive) return;
      if (worn?.dataUrl) {
        apply(await withVariant(worn.dataUrl, worn.variant));
        return;
      }

      if (account?.type === 'microsoft' && account?.name) {
        if (!cached) {
          // ждём настоящий скин (или его отсутствие), не показывая пока стандартного
          try {
            const res = await window.api.skins.fetchPlayer?.(account.name);
            if (!alive) return;
            if (res?.ok && res.data) {
              const real = await withVariant(res.data, null);
              if (real) { apply(real); writeCachedSkin(msKey, real); return; }
            }
          } catch { /* сеть недоступна — ниже фолбэк */ }
          if (!alive) return;
          apply(await fallback());
        } else {
          // кэш уже на экране: обновляем его в фоне и подменяем, только если скин сменился
          window.api.skins.fetchPlayer?.(account.name).then(async (res) => {
            if (!alive || !res?.ok || !res.data) return;
            const real = await withVariant(res.data, null);
            if (!alive || !real) return;
            writeCachedSkin(msKey, real);
            apply(real);
          }).catch(() => {});
        }
        return;
      }

      apply(await fallback());
    }

    resolve();
    const reload = () => { resolve(); };
    window.addEventListener('winmoding:wornskin-changed', reload);
    return () => {
      alive = false;
      window.removeEventListener('winmoding:wornskin-changed', reload);
    };
  }, [account?.id, account?.name, account?.uuid, account?.type]);

  // Загрузка скина в сцену: полотно плавно проявляется только после успешной загрузки.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return undefined;
    if (!skin?.url) { setReady(false); return undefined; }
    let alive = true;
    setReady(false);
    viewer.loadSkin(skin.url, { model: skin.variant === 'slim' ? 'slim' : 'default' })
      .then(() => { if (alive) setReady(true); })
      .catch(async () => {
        if (!alive) return;
        const fb = defaultSkinForName(account?.name) || DEFAULT_SKINS[0];
        if (fb && fb !== skin.url) {
          try {
            await viewer.loadSkin(fb, { model: 'default' });
            if (alive) setReady(true);
            return;
          } catch { /* ignore */ }
        }
        if (alive) setReady(true);
      });
    return () => { alive = false; };
  }, [skin?.url, skin?.variant, account?.name]);

  return (
    <div className={`hp-hero ${ready ? 'is-ready' : 'is-loading'}`} ref={wrapRef}>
      <div className="hp-hero-glow" />
      <div className="hp-hero-floor" />
      <canvas ref={canvasRef} className={ready ? 'hp-canvas-ready' : 'hp-canvas-loading'} />
      {!ready && !empty && (
        <div className="hp-hero-loader" role="status" aria-label="Загрузка персонажа">
          <span /><span /><span />
        </div>
      )}
      {!account && (ready || empty) && (
        <button type="button" className="hp-hero-empty" onClick={onOpenAccounts}>
          <span className="hp-hero-empty-title">Войдите в аккаунт</span>
          <span className="hp-hero-empty-sub">чтобы играть и менять скин</span>
        </button>
      )}
      {account && empty && (
        <button type="button" className="hp-hero-empty" onClick={onOpenSkins}>
          <span className="hp-hero-empty-title">Выбрать скин</span>
          <span className="hp-hero-empty-sub">откройте гардероб и наденьте скин</span>
        </button>
      )}
      {account && !empty && (
        <button type="button" className="hp-hero-edit" onClick={onOpenSkins} title="Открыть гардероб">
          <ShirtIcon width={15} height={15} />
        </button>
      )}
    </div>
  );
}

function ShortcutCard({ icon: Icon, image, title, sub, onClick }) {
  return (
    <button type="button" className="hp-card hp-shortcut" onClick={onClick}>
      <span className="hp-shortcut-icon">
        {image ? <img src={image} alt="" draggable={false} /> : (Icon ? <Icon width={26} height={26} /> : null)}
      </span>
      <span className="hp-shortcut-text">
        <span className="hp-shortcut-title">{title}</span>
        {sub && <span className="hp-shortcut-sub">{sub}</span>}
      </span>
    </button>
  );
}

export default function HomePlay({
  instances, account, settings, onNavigate, onOpenInstance, onOpenAccounts, onInstanceCreated,
  onImportPackFile, onImportInstance,
  runningIds, preparingIds, crashedIds, launchProgress, onPlayInstance, onStopInstance,
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [chosenId, setChosenId] = useState(readLast);
  const [pickedByHand, setPickedByHand] = useState(false);
  const [recent, setRecent] = useState(null);
  const [sceneUrl, setSceneUrl] = useState(null);
  const [startTimes, setStartTimes] = useState({});
  const [, setTick] = useState(0);
  const playRef = useRef(null);
  const instancesRef = useRef(instances);
  instancesRef.current = instances;

  useEffect(() => {
    let alive = true;
    let idle = null;
    let timer = null;
    if (settings?.showRecent === false) { setRecent([]); return () => { alive = false; }; }
    const load = () => {
      if (!alive) return;
      // Pass the already loaded instance list: no second overview at start-up.
      window.api.recents?.worlds?.(instancesRef.current)
        .then((res) => {
          if (!alive) return;
          const worlds = (Array.isArray(res) ? res : (res?.ok ? res.items : [])) || [];
          return window.api.recents?.servers?.().then((sres) => {
            if (!alive) return;
            const servers = ((Array.isArray(sres) ? sres : (sres?.ok ? sres.items : [])) || []).slice(0, 2);
            setRecent([...worlds.map((w) => ({ ...w, kind: 'world' })), ...servers.map((s) => ({ ...s, kind: 'server' }))].slice(0, 4));
          });
        })
        .catch(() => { if (alive) setRecent([]); });
    };
    if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(load, { timeout: 600 });
    else timer = window.setTimeout(load, 80);
    return () => {
      alive = false;
      if (idle != null && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle);
      if (timer != null) window.clearTimeout(timer);
    };
  }, [settings?.showRecent]);

  // Своя картинка за персонажем (Настройки → Интерфейс → Фон → «Фон за персонажем»).
  useEffect(() => {
    let alive = true;
    if (!settings?.homeSceneFile) { setSceneUrl(null); return undefined; }
    window.api.appearance?.getSceneBackground?.().then((res) => {
      if (alive && res?.ok && res.dataUrl) setSceneUrl(res.dataUrl);
    }).catch(() => {});
    return () => { alive = false; };
  }, [settings?.homeSceneFile]);

  const sorted = useMemo(
    () => [...instances].sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)),
    [instances],
  );
  const picked = sorted.find((i) => i.id === chosenId) || sorted[0] || null;

  const runningList = useMemo(
    () => sorted.filter((i) => runningIds?.has(i.id)).sort((a, b) => (startTimes[b.id] || 0) - (startTimes[a.id] || 0)),
    [sorted, runningIds, startTimes],
  );
  const current = picked && runningIds?.has(picked.id) ? picked : (!pickedByHand && runningList[0]) || picked;
  const otherRunning = runningList.filter((i) => i.id !== current?.id).length;

  const running = !!current && !!runningIds?.has(current.id);
  const preparing = !!current && !!preparingIds?.has(current.id);
  const crashed = !!current && !running && !preparing && !!crashedIds?.has(current.id);
  const progress = current ? launchProgress?.[current.id] : null;
  const pct = stagePercent(progress);
  const since = running && current ? startTimes[current.id] : null;

  // Время запуска для «в игре · 12 минут» + редкое обновление подписи.
  useEffect(() => {
    let alive = true;
    window.api.instances.runningStartTimes?.().then((t) => { if (alive) setStartTimes(t || {}); }).catch(() => {});
    return () => { alive = false; };
  }, [runningIds]);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 20000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!pickerOpen) return undefined;
    const onDown = (e) => { if (playRef.current && !playRef.current.contains(e.target)) setPickerOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setPickerOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [pickerOpen]);

  function choose(id) {
    setChosenId(id);
    setPickedByHand(true);
    writeLast(id);
    setPickerOpen(false);
    setPickerQuery('');
  }

  function clearRecent() {
    for (const r of recent || []) {
      if (r.kind === 'world') window.api.recents?.dismiss?.('world', r.instanceId, r.folderName);
      else if (r.kind === 'server') window.api.recents?.dismiss?.('server', r.instanceId, r.address);
    }
    setRecent([]);
  }

  function onMainClick() {
    if (!current || preparing) return;
    if (running) onStopInstance?.(current.id); else onPlayInstance?.(current.id);
  }

  function playRecent(item) {
    if (item.kind === 'instance') { onOpenInstance(item.instanceId); return; }
    const quickPlay = item.kind === 'world'
      ? { type: 'world', target: item.folderName }
      : { type: 'server', target: item.address };
    onOpenInstance(item.instanceId, item.canQuickPlay ? quickPlay : null);
  }

  const continueItems = useMemo(() => {
    if (recent && recent.length) return recent;
    return sorted.slice(0, 4).map((i) => ({
      kind: 'instance', instanceId: i.id, icon: i.icon, title: i.name, sub: describe(i),
    }));
  }, [recent, sorted]);

  const pickList = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((i) => `${i.name} ${describe(i)}`.toLowerCase().includes(q));
  }, [sorted, pickerQuery]);
  const showScene = settings?.homeScene !== false;
  const count = instances.length;

  return (
    <div className="hp-root">
      <div className={`hp-upper ${showScene ? 'with-scene' : ''}`}>
        {showScene && <HeroScene imageUrl={sceneUrl} />}

        <div className="hp-top">
          <div>
            <div className="hp-hello">{greeting()}{account ? ',' : ''}</div>
            <div className="hp-name">{account ? account.name : 'WinModing'}</div>
          </div>
          <div className="hp-top-actions">
            <div className="hp-top-import">
              <ImportPackButton onImportPackFile={onImportPackFile} onImportInstance={onImportInstance} />
            </div>
            <button type="button" className="hp-top-create" onClick={() => setShowCreate(true)} title="Создать сборку">
              <PlusIcon width={16} height={16} /><span>Создать</span>
            </button>
            {account && (
              <button type="button" className="hp-account-chip" onClick={onOpenAccounts} title="Аккаунты">
                <AccountFace account={account} size={28} iconSize={18} plain={settings?.avatarMode === 'classic'} />
                <span className="hp-account-chip-name">{account.name}</span>
              </button>
            )}
            <button type="button" className="hp-settings" onClick={() => onNavigate('settings')} title="Настройки" aria-label="Настройки">
              <img src={settingsPng} alt="" draggable={false} />
            </button>
          </div>
        </div>

        <div className="hp-stage">
          <div className="hp-side hp-side-left">
            <ShortcutCard image={libraryPng} title="Библиотека" sub={`${count} ${plural(count, 'сборка', 'сборки', 'сборок')}`} onClick={() => onNavigate('library')} />
            {settings?.showSearchPage !== false && (
              <ShortcutCard image={searchPng} title="Поиск" sub="Моды и сборки" onClick={() => onNavigate('search')} />
            )}
            <ShortcutCard image={screenshotsPng} title="Галерея" onClick={() => onNavigate('screenshots')} />
            {settings?.showStatsTab !== false && (
              <ShortcutCard image={statsPng} title="Статистика" onClick={() => onNavigate('stats')} />
            )}
            <ShortcutCard image={newspaperPng} title="Modrinth" sub="Каталог модов" onClick={() => onNavigate('modrinth')} />
          </div>

          <div className="hp-character">
            <HeroCharacter account={account} onOpenAccounts={onOpenAccounts} onOpenSkins={() => onNavigate('skins')} />
            <button type="button" className="hp-card hp-wardrobe" onClick={() => onNavigate('skins')}>
              <img src={hangerPng} alt="" draggable={false} />
              <span>Гардероб</span>
            </button>
          </div>

          <div className="hp-side hp-side-right">
            <div className="hp-card hp-recent">
              <div className="hp-recent-head">
                <div className="hp-card-title">{recent && recent.length ? 'Продолжить' : 'Последние сборки'}</div>
                {recent && recent.length > 0 && (
                  <button type="button" className="hp-recent-clear" onClick={clearRecent}>Очистить</button>
                )}
              </div>
              {continueItems.length === 0 && (
                <div className="hp-muted">Здесь появятся ваши миры, серверы и сборки</div>
              )}
              {continueItems.map((r) => (
                <button
                  key={`${r.kind}:${r.instanceId}:${r.folderName || r.address || r.name || r.title || ''}`}
                  type="button"
                  className="hp-recent-row"
                  onClick={() => playRecent(r)}
                  title={r.kind === 'instance' ? 'Открыть сборку' : 'Играть'}
                >
                  <span className="hp-recent-icon">
                    {r.icon ? <img src={r.icon} alt="" draggable={false} /> : r.kind === 'server' ? <ServerIcon width={18} height={18} /> : r.kind === 'instance' ? <BoxIcon width={18} height={18} /> : <GlobeIcon width={18} height={18} />}
                  </span>
                  <span className="hp-recent-body">
                    <span className="hp-recent-title">
                      {r.kind === 'instance' ? r.title : r.kind === 'server' ? r.name : r.levelName}
                    </span>
                    <span className="hp-recent-sub">
                      {r.kind === 'instance' ? r.sub : `${r.kind === 'server' && r.reachable ? `${r.online ?? '?'}/${r.max ?? '?'} онлайн · ` : ''}${r.instanceName}`}
                    </span>
                  </span>
                  <PlayIcon width={14} height={14} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className={`hp-card hp-play ${running ? 'is-running' : ''} ${preparing ? 'is-preparing' : ''}`} ref={playRef}>
        {current ? (
          <>
            <div className="hp-play-icon">
              {current.icon ? <img src={current.icon} alt="" draggable={false} /> : <BoxIcon width={38} height={38} />}
            </div>
            <div className="hp-play-info">
              {running || preparing ? (
                <div className="hp-play-state">
                  <span className="hp-live-dot" />
                  <span>{running ? 'Запущено' : 'Запускается'}</span>
                  {running && since ? <span className="hp-play-since">· {elapsed(Date.now() - since)}</span> : null}
                  {otherRunning > 0 && (
                    <button type="button" className="hp-play-more" onClick={() => setPickerOpen(true)} title="Показать список сборок">
                      ещё {otherRunning} в игре
                    </button>
                  )}
                </div>
              ) : (
                <div className="hp-play-label">{current.lastPlayed ? 'Последняя игра' : 'Выбрана сборка'}</div>
              )}
              <button
                type="button"
                className="hp-play-name"
                onClick={() => setPickerOpen((v) => !v)}
                title={sorted.length > 1 ? 'Выбрать другую сборку' : current.name}
              >
                <span>{current.name}</span>
                {sorted.length > 1 && <ChevronDownIcon width={16} height={16} />}
              </button>
              <div className="hp-play-meta">
                <span>{describe(current)}</span>
                <span className="dot" />
                <span>Всего в игре {formatDuration(current.totalPlaytimeMs || 0)}</span>
                {current.lastPlayed ? (
                  <>
                    <span className="dot" />
                    <span>{formatRelativeDate(new Date(current.lastPlayed).toISOString())}</span>
                  </>
                ) : null}
              </div>
              {preparing && (
                <div className="hp-play-progress" title={stageLabel(progress, current)}>
                  <div className={`progress-bar-track ${pct == null ? 'indeterminate' : ''}`}>
                    <div className="progress-bar-fill" style={pct == null ? undefined : { width: `${pct}%` }} />
                  </div>
                  <span>{stageLabel(progress, current)}</span>
                </div>
              )}
              {crashed && <div className="hp-play-crash">Прошлый запуск завершился с ошибкой</div>}
            </div>

            {running || preparing ? (
              <div className="hp-quick">
                <button type="button" className="hp-quick-btn" onClick={() => window.api.instances.openFolder(current.id)} title="Открыть папку сборки в проводнике">
                  <FolderIcon width={18} height={18} /><span>Папка</span>
                </button>
                <button type="button" className="hp-quick-btn" onClick={() => onOpenInstance(current.id, null, false, 'log')} title="Журнал игры">
                  <TerminalIcon width={18} height={18} /><span>Консоль</span>
                </button>
                <button type="button" className="hp-quick-btn" onClick={() => onOpenInstance(current.id)} title="Страница сборки">
                  <BoxIcon width={18} height={18} /><span>Сборка</span>
                </button>
                <button
                  type="button" className="hp-quick-btn"
                  onClick={() => onPlayInstance?.(current.id, { openAccounts: true })}
                  title="Запустить ещё аккаунт в этой сборке, не закрывая текущие окна"
                >
                  <PlayIcon width={18} height={18} /><span>Ещё аккаунт</span>
                </button>
                <button
                  type="button" className="hp-quick-btn"
                  onClick={() => openVisualsPicker({ instanceId: current.id, name: current.name, mcVersion: current.mcVersion })}
                  title="Визуалы мода Millida"
                >
                  <StarIcon width={18} height={18} /><span>Визуалы</span>
                </button>
              </div>
            ) : (
              <>
                <button type="button" className="hp-link" onClick={() => onOpenInstance(current.id)}>Открыть</button>
                <button
                  type="button" className="hp-link"
                  onClick={() => openVisualsPicker({ instanceId: current.id, name: current.name, mcVersion: current.mcVersion })}
                >Визуалы</button>
                <button type="button" className="hp-link" onClick={() => onOpenInstance(current.id, null, true)}>Настройки</button>
                <button type="button" className="hp-link" onClick={() => window.api.instances.openFolder(current.id)}>Папка</button>
              </>
            )}

            <button
              type="button"
              className={`btn btn-primary hp-play-btn ${running ? 'stop' : ''}`}
              disabled={preparing}
              onClick={onMainClick}
            >
              {running ? <StopIcon width={20} height={20} /> : <PlayIcon width={20} height={20} />}
              {running ? 'Остановить' : preparing ? 'Запуск…' : 'Играть'}
            </button>

            {pickerOpen && (
              <div className="hp-picker">
                <div className="hp-picker-search">
                  <SearchIcon width={14} height={14} />
                  <input
                    autoFocus
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                    placeholder="Поиск сборок…"
                  />
                </div>
                {pickList.map((i) => (
                  <button key={i.id} type="button" className={`hp-picker-row ${i.id === current.id ? 'active' : ''}`} onClick={() => choose(i.id)}>
                    {runningIds?.has(i.id) && <span className="hp-live-dot" title="Запущено" />}
                    <span className="hp-recent-icon">{i.icon ? <img src={i.icon} alt="" draggable={false} /> : <BoxIcon width={18} height={18} />}</span>
                    <span className="hp-recent-body">
                      <span className="hp-recent-title">{i.name}</span>
                      <span className="hp-recent-sub">{describe(i)}</span>
                    </span>
                  </button>
                ))}
                {pickList.length === 0 && <div className="hp-muted hp-picker-empty">Ничего не найдено</div>}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="hp-play-icon"><BoxIcon width={38} height={38} /></div>
            <div className="hp-play-info">
              <div className="hp-play-label">Библиотека пуста</div>
              <div className="hp-play-name static">Пока нет ни одной сборки</div>
              <div className="hp-play-meta"><span>Создайте первую сборку — она появится здесь и в библиотеке</span></div>
            </div>
            <button type="button" className="hp-link" onClick={() => onNavigate('library')}>Библиотека</button>
            <button type="button" className="btn btn-primary hp-play-btn" onClick={() => setShowCreate(true)}>
              <PlusIcon width={20} height={20} /> Создать сборку
            </button>
          </>
        )}
      </div>

      {showCreate && (
        <CreateInstanceModal
          onClose={() => setShowCreate(false)}
          onCreated={(instance) => {
            setShowCreate(false);
            onInstanceCreated?.(instance);
          }}
        />
      )}
    </div>
  );
}
