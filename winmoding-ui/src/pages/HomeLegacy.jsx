// «Лаунчер» — третий главный экран в духе классических лаунчеров (Legacy Launcher / TLauncher),
// но без рекламы и промо: солнечный пиксельный пейзаж, компактная панель запуска слева
// и список сборок справа. Все данные и запуск — настоящие, из WinModing.
import { useEffect, useMemo, useRef, useState } from 'react';
import AccountFace from '../components/AccountFace.jsx';
import CreateInstanceModal from '../components/CreateInstanceModal.jsx';
import ImportPackButton from '../components/ImportPackButton.jsx';
import {
  PlayIcon, StopIcon, BoxIcon, PlusIcon, SettingsIcon, FolderIcon, TerminalIcon,
  SearchIcon, CameraIcon, BarChartIcon, ShirtIcon, StarIcon, LibraryIcon, ModrinthIcon,
  ServerIcon, GlobeIcon,
} from '../components/Icons.jsx';
import { openVisualsPicker } from '../utils/visualsPreset.js';
import { formatDuration, formatRelativeDate } from '../api/modrinth.js';
import { stageLabel, stagePercent } from '../utils/launchStages.js';
import logoPng from '../assets/logo.png';
import './home-legacy.css';

const LAST_KEY = 'winmoding.homeLegacy.instance';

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

function accountType(account) {
  if (!account) return 'аккаунт не выбран';
  if (account.type === 'microsoft') return 'Microsoft';
  if (account.type === 'ely') return 'ely.by';
  return 'Оффлайн';
}

function readLast() {
  try { return localStorage.getItem(LAST_KEY); } catch { return null; }
}
function writeLast(id) {
  try { localStorage.setItem(LAST_KEY, id); } catch { /* ignore */ }
}

function plural(n, one, few, many) {
  const n10 = Math.abs(n) % 10;
  const n100 = Math.abs(n) % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
  return many;
}

export default function HomeLegacy({
  instances, account, settings, onNavigate, onOpenInstance, onOpenAccounts, onInstanceCreated,
  onImportPackFile, onImportInstance,
  runningIds, preparingIds, crashedIds, launchProgress, onPlayInstance, onStopInstance,
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [chosenId, setChosenId] = useState(readLast);
  const [pickedByHand, setPickedByHand] = useState(false);
  const [recent, setRecent] = useState([]);
  const listRef = useRef(null);
  const instancesRef = useRef(instances);
  instancesRef.current = instances;

  // Недавние миры и серверы (как в «Библиотеке» и «Игровом»), с учётом настройки «Недавние».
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
            setRecent([...worlds.map((w) => ({ ...w, kind: 'world' })), ...servers.map((s) => ({ ...s, kind: 'server' }))].slice(0, 3));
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

  function playRecent(item) {
    const quickPlay = item.kind === 'world'
      ? { type: 'world', target: item.folderName }
      : { type: 'server', target: item.address };
    onOpenInstance(item.instanceId, item.canQuickPlay ? quickPlay : null);
  }

  function clearRecent() {
    for (const r of recent || []) {
      if (r.kind === 'world') window.api.recents?.dismiss?.('world', r.instanceId, r.folderName);
      else if (r.kind === 'server') window.api.recents?.dismiss?.('server', r.instanceId, r.address);
    }
    setRecent([]);
  }

  const [query, setQuery] = useState('');
  const sorted = useMemo(
    () => [...instances].sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)),
    [instances],
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((i) => `${i.name} ${describe(i)}`.toLowerCase().includes(q));
  }, [sorted, query]);
  const picked = sorted.find((i) => i.id === chosenId) || sorted[0] || null;
  const runningList = useMemo(
    () => sorted.filter((i) => runningIds?.has(i.id)),
    [sorted, runningIds],
  );
  const current = picked && runningIds?.has(picked.id) ? picked : (!pickedByHand && runningList[0]) || picked;

  const running = !!current && !!runningIds?.has(current.id);
  const preparing = !!current && !!preparingIds?.has(current.id);
  const crashed = !!current && !running && !preparing && !!crashedIds?.has(current.id);
  const progress = current ? launchProgress?.[current.id] : null;
  const pct = stagePercent(progress);

  const totalPlaytime = useMemo(
    () => instances.reduce((sum, i) => sum + (Number(i.totalPlaytimeMs) || 0), 0),
    [instances],
  );

  useEffect(() => {
    if (!chosenId) return;
    const row = listRef.current?.querySelector(`[data-id="${String(chosenId).replace(/"/g, '\\"')}"]`);
    row?.scrollIntoView?.({ block: 'nearest' });
  }, [chosenId]);

  function choose(id) {
    setChosenId(id);
    setPickedByHand(true);
    writeLast(id);
  }

  function onMainClick() {
    if (!current || preparing) return;
    if (running) onStopInstance?.(current.id);
    else onPlayInstance?.(current.id);
  }

  function openInstance(inst) {
    if (inst) onOpenInstance(inst.id);
  }

  const showSearch = settings?.showSearchPage !== false;
  const showStats = settings?.showStatsTab !== false;

  return (
    <div className="lg-root">
      {/* Пиксельный солнечный пейзаж: небо, солнце, облака и террасы холмов. */}
      <div className="lg-scene" aria-hidden="true">
        <div className="lg-sun" />
        <div className="lg-cloud lg-cloud-1" />
        <div className="lg-cloud lg-cloud-2" />
        <div className="lg-cloud lg-cloud-3" />
        <div className="lg-cloud lg-cloud-4" />
        <svg className="lg-hills lg-hills-far" viewBox="0 0 1200 300" preserveAspectRatio="none">
          <path d="M0 196 H90 V176 H190 V156 H290 V172 H400 V140 H520 V124 H620 V148 H740 V166 H860 V136 H980 V158 H1100 V180 H1200 V300 H0 Z" fill="#9bc97c" />
        </svg>
        <svg className="lg-hills lg-hills-mid" viewBox="0 0 1200 300" preserveAspectRatio="none">
          <path d="M0 224 H80 V204 H200 V184 H330 V200 H430 V176 H560 V196 H680 V212 H800 V188 H930 V204 H1060 V220 H1200 V300 H0 Z" fill="#6fae55" />
        </svg>
        <svg className="lg-hills lg-hills-near" viewBox="0 0 1200 300" preserveAspectRatio="none">
          <path d="M0 264 H110 V244 H240 V228 H380 V244 H500 V228 H640 V248 H780 V232 H900 V252 H1030 V240 H1200 V300 H0 Z" fill="#4c8c3f" />
        </svg>
        <div className="lg-ground" />
      </div>

      <div className="lg-content">
        <header className="lg-head">
          <div className="lg-brand">
            <img src={logoPng} alt="" draggable={false} />
            <div className="lg-brand-text">
              <b>WinModing</b>
              <span>Лаунчер Minecraft</span>
            </div>
          </div>
          <div className="lg-head-actions">
            <button type="button" className="lg-account" onClick={onOpenAccounts} title="Управление аккаунтами">
              <span className="lg-account-face">
                <AccountFace account={account} size={34} iconSize={20} plain={settings?.avatarMode === 'classic'} />
              </span>
              <span className="lg-account-text">
                <b>{account ? account.name : 'Войти в аккаунт'}</b>
                <i>{accountType(account)}</i>
              </span>
            </button>
            <button type="button" className="lg-icon-btn" onClick={() => onNavigate('settings')} title="Настройки" aria-label="Настройки">
              <SettingsIcon width={19} height={19} />
            </button>
          </div>
        </header>

        <div className="lg-main">
          <section className="lg-panel lg-console" aria-label="Запуск игры">
            <div className="lg-console-head">
              <span className="lg-kicker">Запуск</span>
              {sorted.length > 0 && (
                <span className="lg-console-count">{sorted.length} {plural(sorted.length, 'сборка', 'сборки', 'сборок')}</span>
              )}
            </div>

            {current ? (
              <>
                <div className="lg-selected">
                  <div className="lg-selected-icon">
                    {current.icon ? <img src={current.icon} alt="" draggable={false} /> : <BoxIcon width={38} height={38} />}
                  </div>
                  <div className="lg-selected-info">
                    <button type="button" className="lg-selected-name" onClick={() => openInstance(current)} title="Открыть страницу сборки">
                      {current.name}
                    </button>
                    <div className="lg-selected-tags">
                      <span className="lg-tag">{describe(current)}</span>
                      {running && <span className="lg-tag lg-tag-live">в игре</span>}
                      {preparing && <span className="lg-tag lg-tag-live">запускается</span>}
                    </div>
                  </div>
                </div>

                <dl className="lg-stats">
                  <div>
                    <dt>Наиграно</dt>
                    <dd>{formatDuration(current.totalPlaytimeMs || 0)}</dd>
                  </div>
                  <div>
                    <dt>Последний запуск</dt>
                    <dd>{current.lastPlayed ? formatRelativeDate(new Date(current.lastPlayed).toISOString()) : 'ещё не было'}</dd>
                  </div>
                </dl>

                {preparing && (
                  <div className="lg-progress" title={stageLabel(progress, current)}>
                    <div className={`progress-bar-track ${pct == null ? 'indeterminate' : ''}`}>
                      <div className="progress-bar-fill" style={pct == null ? undefined : { width: `${pct}%` }} />
                    </div>
                    <span>{stageLabel(progress, current)}</span>
                  </div>
                )}
                {crashed && <div className="lg-crash">Прошлый запуск завершился с ошибкой</div>}

                {recent.length > 0 && (
                  <div className="lg-recent">
                    <div className="lg-recent-head">
                      <div className="lg-recent-title">Недавние</div>
                      <button type="button" className="lg-recent-clear" onClick={clearRecent}>Очистить</button>
                    </div>
                    {recent.map((r) => (
                      <button
                        key={`${r.kind}:${r.instanceId}:${r.folderName || r.address || ''}`}
                        type="button"
                        className="lg-recent-row"
                        onClick={() => playRecent(r)}
                        title={r.kind === 'server' ? 'Подключиться к серверу' : 'Продолжить в мире'}
                      >
                        <span className="lg-recent-icon">
                          {r.icon ? <img src={r.icon} alt="" draggable={false} /> : r.kind === 'server' ? <ServerIcon width={14} height={14} /> : <GlobeIcon width={14} height={14} />}
                        </span>
                        <span className="lg-recent-body">
                          <b>{r.kind === 'server' ? r.name : r.levelName}</b>
                          <i>{r.instanceName}{r.kind === 'server' && r.reachable ? ` · ${r.online ?? '?'}/${r.max ?? '?'} онлайн` : ''}</i>
                        </span>
                        <PlayIcon width={13} height={13} />
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  className={`lg-play-btn ${running ? 'stop' : ''}`}
                  disabled={preparing}
                  onClick={onMainClick}
                >
                  {running ? <StopIcon width={22} height={22} /> : <PlayIcon width={22} height={22} />}
                  <span>{running ? 'Остановить' : preparing ? 'Запуск…' : 'Играть'}</span>
                </button>

                <div className="lg-console-links">
                  {running || preparing ? (
                    <>
                      <button type="button" className="lg-link-btn" onClick={() => window.api.instances.openFolder(current.id)} title="Открыть папку сборки">
                        <FolderIcon width={15} height={15} /> Папка
                      </button>
                      <button type="button" className="lg-link-btn" onClick={() => onOpenInstance(current.id, null, false, 'log')} title="Журнал игры">
                        <TerminalIcon width={15} height={15} /> Консоль
                      </button>
                      <button type="button" className="lg-link-btn" onClick={() => openInstance(current)}>
                        <BoxIcon width={15} height={15} /> Сборка
                      </button>
                      <button
                        type="button" className="lg-link-btn"
                        onClick={() => onPlayInstance?.(current.id, { openAccounts: true })}
                        title="Запустить ещё аккаунт в этой сборке, не закрывая текущие окна"
                      >
                        <PlayIcon width={15} height={15} /> Ещё аккаунт
                      </button>
                      <button
                        type="button" className="lg-link-btn"
                        onClick={() => openVisualsPicker({ instanceId: current.id, name: current.name, mcVersion: current.mcVersion })}
                        title="Визуалы мода Millida"
                      >
                        <StarIcon width={15} height={15} /> Визуалы
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="lg-link-btn" onClick={() => openInstance(current)}>
                        <BoxIcon width={15} height={15} /> Открыть сборку
                      </button>
                      <button
                        type="button" className="lg-link-btn"
                        onClick={() => openVisualsPicker({ instanceId: current.id, name: current.name, mcVersion: current.mcVersion })}
                        title="Визуалы мода Millida"
                      >
                        <StarIcon width={15} height={15} /> Визуалы
                      </button>
                      <button type="button" className="lg-link-btn" onClick={() => onOpenInstance(current.id, null, true)}>
                        <SettingsIcon width={15} height={15} /> Настройки
                      </button>
                      <button type="button" className="lg-link-btn" onClick={() => window.api.instances.openFolder(current.id)}>
                        <FolderIcon width={15} height={15} /> Папка
                      </button>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="lg-empty-console">
                <div className="lg-selected-icon lg-empty-icon"><BoxIcon width={40} height={40} /></div>
                <div className="lg-empty-title">Пока нет ни одной сборки</div>
                <p>Создайте первую сборку: версия, загрузчик и иконка выбираются в пару кликов.</p>
                <button type="button" className="lg-play-btn" onClick={() => setShowCreate(true)}>
                  <PlusIcon width={22} height={22} />
                  <span>Создать сборку</span>
                </button>
                <div className="lg-console-links">
                  {showSearch && (
                    <button type="button" className="lg-link-btn" onClick={() => onNavigate('search')}>
                      <SearchIcon width={15} height={15} /> Найти готовую сборку
                    </button>
                  )}
                  <button type="button" className="lg-link-btn" onClick={() => setShowCreate(true)}>
                    <PlusIcon width={15} height={15} /> Создать сборку
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="lg-panel lg-library" aria-label="Мои сборки">
            <div className="lg-lib-head">
              <div>
                <span className="lg-kicker">Библиотека</span>
                <h2 className="lg-lib-title">Мои сборки</h2>
              </div>
              <div className="lg-lib-actions">
                <ImportPackButton onImportPackFile={onImportPackFile} onImportInstance={onImportInstance} />
                <button type="button" className="lg-btn" onClick={() => setShowCreate(true)}>
                  <PlusIcon width={15} height={15} /> Создать
                </button>
                <button type="button" className="lg-btn" onClick={() => onNavigate('library')}>
                  Вся библиотека
                </button>
              </div>
            </div>

            {sorted.length === 0 ? (
              <div className="lg-lib-empty">
                <div className="lg-lib-empty-icon"><BoxIcon width={34} height={34} /></div>
                <b>Здесь появятся ваши сборки</b>
                <span>Можно создать свою или найти готовую в каталоге Modrinth и CurseForge.</span>
                <div className="lg-lib-empty-actions">
                  {showSearch && (
                    <>
                      <button type="button" className="lg-btn" onClick={() => setShowCreate(true)}><PlusIcon width={15} height={15} /> Создать сборку</button>
                      <button type="button" className="lg-btn" onClick={() => onNavigate('search')}><SearchIcon width={15} height={15} /> Открыть поиск</button>
                    </>
                  )}
                  {!showSearch && (
                    <button type="button" className="lg-btn" onClick={() => setShowCreate(true)}><PlusIcon width={15} height={15} /> Создать сборку</button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="lg-lib-search">
                  <SearchIcon width={14} height={14} />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск сборок…" />
                </div>
                {filtered.length === 0 ? (
                  <div className="lg-lib-empty">
                    <b>Ничего не найдено</b>
                    <span>Попробуйте изменить запрос или название сборки.</span>
                  </div>
                ) : (
                <div className="lg-build-list" ref={listRef}>
                  {filtered.map((inst) => {
                    const active = current && current.id === inst.id;
                    const isRunning = runningIds?.has(inst.id);
                    return (
                      <button
                        key={inst.id}
                        type="button"
                        data-id={inst.id}
                        className={`lg-build-row ${active ? 'active' : ''}`}
                        onClick={() => choose(inst.id)}
                        onDoubleClick={() => openInstance(inst)}
                        title="Выбрать сборку · двойной клик — открыть"
                      >
                        <span className="lg-build-icon">
                          {inst.icon ? <img src={inst.icon} alt="" draggable={false} /> : <BoxIcon width={20} height={20} />}
                        </span>
                        <span className="lg-build-text">
                          <b>{inst.name}</b>
                          <i>{describe(inst)}{inst.lastPlayed ? ` · ${formatRelativeDate(new Date(inst.lastPlayed).toISOString())}` : ''}</i>
                        </span>
                        {isRunning && <span className="lg-running-dot" title="Запущена" />}
                        <span className="lg-build-check">{active ? 'Выбрана' : ''}</span>
                      </button>
                    );
                  })}
                </div>
                )}
                <div className="lg-lib-foot">
                  <button type="button" className="lg-foot-link" onClick={() => onOpenInstance(current?.id)} disabled={!current}>
                    Открыть выбранную
                  </button>
                  <button type="button" className="lg-foot-link" onClick={() => onNavigate('library')}>
                    Все сборки и папки →
                  </button>
                </div>
              </>
            )}
          </section>
        </div>

        <footer className="lg-taskbar">
          <nav className="lg-nav" aria-label="Разделы">
            <button type="button" onClick={() => onNavigate('library')}><LibraryIcon width={16} height={16} /> Библиотека</button>
            {showSearch && <button type="button" onClick={() => onNavigate('search')}><SearchIcon width={16} height={16} /> Поиск</button>}
            <button type="button" onClick={() => onNavigate('skins')}><ShirtIcon width={16} height={16} /> Гардероб</button>
            <button type="button" onClick={() => onNavigate('screenshots')}><CameraIcon width={16} height={16} /> Галерея</button>
            {showStats && <button type="button" onClick={() => onNavigate('stats')}><BarChartIcon width={16} height={16} /> Статистика</button>}
            <button type="button" onClick={() => onNavigate('modrinth')}><ModrinthIcon width={16} height={16} /> Modrinth</button>
          </nav>
          <span className="lg-taskbar-info">
            {instances.length > 0
              ? `Всего в игре: ${formatDuration(totalPlaytime)}`
              : 'WinModing · всё готово к первой сборке'}
          </span>
        </footer>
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
