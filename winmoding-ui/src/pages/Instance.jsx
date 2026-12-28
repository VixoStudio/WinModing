import ProjectPage from '../components/ProjectPage.jsx';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import { useEffect, useRef, useState } from 'react';
import {
  BoxIcon, PlayIcon, StopIcon, FolderIcon, TrashIcon, GearIcon, MoreVerticalIcon, PauseIcon, CloseIcon, RefreshIcon, CheckIcon, ChevronDownIcon, StarIcon, SwapIcon,
} from '../components/Icons.jsx';
import AccountFace from '../components/AccountFace.jsx';
import { installPercent, installLabel, isActiveInstall } from '../utils/installs.js';
import ContentTab from '../components/ContentTab.jsx';
import HorizonModsTab from '../components/HorizonModsTab.jsx';
import FilesTab from '../components/FilesTab.jsx';
import WorldsTab from '../components/WorldsTab.jsx';
import LogTab from '../components/LogTab.jsx';
import InstanceSettingsModal from '../components/InstanceSettingsModal.jsx';
import SettingsTransferModal from '../components/SettingsTransferModal.jsx';
import ProjectFinder from '../components/ProjectFinder.jsx';
import CrashPanel from '../components/CrashPanel.jsx';
import { formatDuration, formatRelativeDate } from '../api/modrinth.js';
import { formatBytes } from '../utils/formatBytes.js';
import { stageLabel, stagePercent } from '../utils/launchStages.js';
import { useOrder } from '../utils/useOrder.js';
import {
  createLogBuffer, pushLog, mergeInitialLog, resetLog, logSnapshot,
} from '../utils/logBuffer.js';
import { wmConfirm, wmAlert } from '../utils/dialog.js';
import { openVisualsPicker } from '../utils/visualsPreset.js';

const LOG_FLUSH_MS = 150; // как часто накопленные строки журнала попадают на экран

const TABS = [
  { id: 'content', label: 'Контент' },
  { id: 'files', label: 'Файлы' },
  { id: 'worlds', label: 'Миры' },
  { id: 'log', label: 'Журнал' },
];

const TAB_IDS = TABS.map((t) => t.id);

// MR/CF badge + "check for a pack update" button shown next to a modpack
// instance's name — separate from the per-mod update checker on the Контент
// tab, this asks whether the *pack itself* (as published on Modrinth/
// CurseForge) has a newer version.
function PackUpdateRow({
  instance, packInstall, onControlInstall, onUpdatePack,
}) {
  const [check, setCheck] = useState(null); // null | 'checking' | { ok, hasUpdate, latest, error }
  const running = packInstall && isActiveInstall(packInstall);
  const paused = packInstall?.status === 'paused';

  async function runCheck() {
    setCheck('checking');
    setCheck(await window.api.instances.checkPackUpdate(instance.id));
  }

  return (
    <div className="pack-update-row">
      <span className={`platform-chip ${instance.source}`}>{instance.source === 'modrinth' ? 'MR' : 'CF'}</span>
      {running ? (
        <div className="download-tile-bar" style={{ flex: 1, maxWidth: 260 }}>
          <div className={`progress-bar-track ${installPercent(packInstall) == null && !paused ? 'indeterminate' : ''}`}>
            <div className="progress-bar-fill" style={installPercent(packInstall) == null ? (paused ? { width: '4%' } : undefined) : { width: `${installPercent(packInstall)}%` }} />
          </div>
          <span className="download-tile-pct">{installLabel(packInstall)}</span>
          <button className="download-tile-btn" title={paused ? 'Продолжить' : 'Пауза'} disabled={packInstall.status === 'cancelling'} onClick={() => onControlInstall(packInstall.id, paused ? 'resume' : 'pause')}>
            {paused ? <PlayIcon width={12} height={12} /> : <PauseIcon width={12} height={12} />}
          </button>
          <button className="download-tile-btn danger" title="Отменить" disabled={packInstall.status === 'cancelling'} onClick={async () => { if (await wmConfirm('Отменить обновление сборки?')) onControlInstall(packInstall.id, 'cancel'); }}>
            <CloseIcon width={12} height={12} />
          </button>
        </div>
      ) : check?.hasUpdate ? (
        <>
          <span className="hint-text">Доступна новая версия сборки{check.latest?.name ? `: ${check.latest.name}` : ''}</span>
          <button className="btn btn-primary" style={{ padding: '6px 14px', fontSize: 13 }} onClick={() => onUpdatePack(instance)}>Обновить сборку</button>
        </>
      ) : (
        <button className="btn" style={{ padding: '6px 14px', fontSize: 13 }} onClick={runCheck} disabled={check === 'checking'}>
          <RefreshIcon width={13} height={13} className={check === 'checking' ? 'pack-update-spin' : ''} />
          {check === 'checking' ? 'Проверка…' : 'Проверить обновление сборки'}
        </button>
      )}
      {check && check.ok === false && <span className="error-text">{check.error}</span>}
      {check && check.ok && !check.hasUpdate && <span className="hint-text">Установлена последняя версия сборки.</span>}
    </div>
  );
}

export default function Instance({
  instance, account, onDeleted, onRenamed, onDuplicated, runningIds, setRunningIds, initialQuickPlay, initialShowSettings, initialOpenAccounts, onCrashDismiss, onFindingChange,
  packInstall, onControlInstall, onUpdatePack, initialTab,
}) {
  const [status, setStatus] = useState('idle');
  const [progress, setProgress] = useState(null);
  // Журнал: строки копятся в буфере (ref) и попадают в состояние раз в LOG_FLUSH_MS — иначе каждая строка stdout
  // перерисовывала бы всю страницу и пересчитывала весь текст.
  const logBufRef = useRef(null);
  if (!logBufRef.current) logBufRef.current = createLogBuffer();
  const logDirtyRef = useRef(false);
  const [logSnap, setLogSnap] = useState({ text: '', base: 0 });
  const [error, setError] = useState(null);
  const [tab, setTab] = useState(TAB_IDS.includes(initialTab) ? initialTab : 'content');
  const { order: tabOrder, itemProps: tabProps } = useOrder('instanceTabOrder', TAB_IDS); // draggable tab buttons
  const [logView, setLogView] = useState('log'); // 'log' | 'monitor' inside the Журнал tab
  const [logToolbarSlot, setLogToolbarSlot] = useState(null); // where LogTab puts its filters: next to the Журнал/Монитор switch
  const [menuOpen, setMenuOpen] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [pickedAccounts, setPickedAccounts] = useState(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [runningAccounts, setRunningAccounts] = useState([]);
  useEffect(() => { if (initialOpenAccounts) setAccountMenuOpen(true); }, [initialOpenAccounts]);
  useEffect(() => {
    if (!menuOpen && !accountMenuOpen) return undefined;
    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
        setAccountMenuOpen(false);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen, accountMenuOpen]);
  const [showSettings, setShowSettings] = useState(!!initialShowSettings);
  const [transferOpen, setTransferOpen] = useState(false);
  const [finding, setFinding] = useState(false);
  const [viewProject, setViewProject] = useState(null); // { platform, projectId, type } — a project page opened from the content list

  // Lets the app (Discord status) know the mod finder is open.
  useEffect(() => {
    onFindingChange?.(finding || !!viewProject);
    return () => onFindingChange?.(false);
  }, [finding, viewProject]);
  const [contentRefreshKey, setContentRefreshKey] = useState(0);
  const [launchKey, setLaunchKey] = useState(0);
  const [sizeInfo, setSizeInfo] = useState(null);

  // Folder size + mod count: on open, and again after a launch/install
  // finishes or mods change (the game can add gigabytes of worlds/logs).
  useEffect(() => {
    let cancelled = false;
    window.api.instances.getSize(instance.id).then((res) => {
      if (!cancelled && res?.ok) setSizeInfo(res);
    });
    return () => { cancelled = true; };
  }, [instance.id, status, contentRefreshKey]);
  const consumedQuickPlayRef = useRef(null);

  // Crash analysis: whatever happened last time this instance was launched
  // (also when it was started from a library card), plus live crashes.
  const [crash, setCrash] = useState(null);
  useEffect(() => {
    let cancelled = false;
    setCrash(null);
    window.api.instances.getLastCrash(instance.id).then((c) => { if (!cancelled) setCrash(c); });
    const off = window.api.instances.onCrash((p) => { if (p.instanceId === instance.id) setCrash(p.analysis); });
    return () => { cancelled = true; off(); };
  }, [instance.id]);

  function dismissCrash() {
    setCrash(null);
    window.api.instances.clearCrash(instance.id);
    onCrashDismiss?.(instance.id);
  }

  const isRunning = runningIds.has(instance.id);

  useEffect(() => {
    let alive = true;
    window.api.auth.listAccounts().then((res) => {
      if (!alive) return;
      const list = res?.accounts || [];
      setAccounts(list);
      setPickedAccounts((prev) => {
        if (prev && prev.size) return prev;
        const main = list.find((a) => a.isMain) || list[0] || account;
        return new Set([main?.id].filter(Boolean));
      });
    }).catch(() => {});
    return () => { alive = false; };
  }, [account?.id]);

  // Account windows that are live right now for this profile. While the profile
  // is running the list is polled so a single window can be stopped on its own and
  // accounts that are already in game are not offered for a duplicate launch.
  const runningAccountIds = new Set(runningAccounts.map((row) => row.accountId).filter(Boolean));
  const refreshRunningAccounts = () => {
    if (!window.api.instances.runningAccounts) return;
    window.api.instances.runningAccounts(instance.id)
      .then((rows) => { if (Array.isArray(rows)) setRunningAccounts(rows); })
      .catch(() => {});
  };
  useEffect(() => {
    if (!isRunning) { setRunningAccounts([]); return undefined; }
    refreshRunningAccounts();
    const timer = setInterval(refreshRunningAccounts, 2500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance.id, isRunning]);

  async function handleStopLaunch(launchId) {
    setRunningAccounts((prev) => prev.filter((row) => row.launchId !== launchId));
    try { await window.api.instances.stopLaunch?.(instance.id, launchId); } catch { /* window may have closed already */ }
  }

  const selectableAccounts = accounts.filter((a) => !runningAccountIds.has(a.id));
  const pickedAvailable = [...(pickedAccounts || [])].filter((id) => !runningAccountIds.has(id));
  const defaultAvailableId = (selectableAccounts.find((a) => a.id === account?.id) || selectableAccounts[0])?.id || null;
  const selectedAccountIds = new Set(pickedAvailable.length ? pickedAvailable : [defaultAvailableId].filter(Boolean));
  function toggleAccount(id) {
    if (runningAccountIds.has(id)) return;
    setPickedAccounts((prev) => {
      const next = new Set(prev && prev.size ? [...prev].filter((x) => !runningAccountIds.has(x)) : selectedAccountIds);
      if (next.has(id)) next.delete(id); else next.add(id);
      if (!next.size) next.add(id);
      return next;
    });
  }

  useEffect(() => {
    setStatus(isRunning ? 'running' : 'idle');
    clearLog();
    setError(null);
    setProgress(null);
    setTab(TAB_IDS.includes(initialTab) ? initialTab : 'content');
    setFinding(false);
  }, [instance.id, initialTab]);

  // Opening the page of a game that is already running (or just ran): pick up what it has printed so far — the live
  // feed below only delivers lines while this page is open, so with two games the other one's log would be empty.
  useEffect(() => {
    let cancelled = false;
    window.api.instances.getLiveLog(instance.id).then((lines) => {
      // строки, пришедшие, пока шел этот запрос, уже лежат в буфере: склеиваем, а не затираем
      if (!cancelled && Array.isArray(lines) && lines.length) { mergeInitialLog(logBufRef.current, lines); logDirtyRef.current = true; }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [instance.id]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!logDirtyRef.current) return;
      logDirtyRef.current = false;
      setLogSnap(logSnapshot(logBufRef.current));
    }, LOG_FLUSH_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const offProgress = window.api.instances.onProgress((p) => {
      if (p.instanceId !== instance.id) return;
      if (p.stage === 'preparing') setCrash(null); // a new launch replaces the old crash report
      setProgress(p);
      if (p.stage === 'error') { setStatus('error'); setError(p.error); }
      else if (p.stage === 'running') setStatus('running');
      else setStatus('preparing');
    });
    const offLog = window.api.instances.onLog((p) => {
      if (p.instanceId !== instance.id) return;
      pushLog(logBufRef.current, [p.line]);
      logDirtyRef.current = true;
    });
    const offExit = window.api.instances.onExit((p) => {
      if (p.instanceId !== instance.id) return;
      setStatus('idle');
      setRunningIds((prev) => { const next = new Set(prev); next.delete(instance.id); return next; });
      const message = p.signal === 'stopped' ? 'Остановлено пользователем'
        : p.signal === 'stale' ? 'Игра уже была закрыта'
        : `Процесс завершился с кодом ${p.code}`;
      pushLog(logBufRef.current, [`\n[launcher] ${message}\n`]);
      logDirtyRef.current = true;
    });
    return () => { offProgress(); offLog(); offExit(); };
  }, [instance.id]);

  function clearLog() {
    resetLog(logBufRef.current);
    logDirtyRef.current = false;
    setLogSnap({ text: '', base: 0 });
  }

  async function handlePlay(quickPlay = null, forceRestart = false) {
    setError(null);
    setCrash(null);
    const ids = [...selectedAccountIds].filter((id) => !runningAccountIds.has(id));
    if (!ids.length) {
      if (isRunning) { setAccountMenuOpen(true); return; }
      setStatus('error');
      setError('Сначала войдите в аккаунт (Настройки или иконка аккаунта в боковой панели).');
      return;
    }
    setStatus('preparing');
    if (!isRunning) {
      clearLog();
      setLaunchKey((k) => k + 1);
      setTab('log');
    }
    const failures = [];
    let anyStarted = false;
    for (const accountId of ids) {
      let res;
      try {
        res = await window.api.instances.launch(instance.id, { ...(quickPlay && typeof quickPlay === 'object' ? quickPlay : {}), accountId }, forceRestart);
      } catch (err) {
        // без этого статус навсегда оставался «Подготовка…» и кнопка «Играть» не включалась
        failures.push(String(err?.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
        continue;
      }
      if (res?.alreadyStarting) { anyStarted = true; continue; }
      if (res?.cancelled) continue;
      if (!res?.ok) {
        if (res?.error === 'Already running') continue; // another window of this profile is already starting
        failures.push(res?.error || 'Не удалось запустить игру');
        continue;
      }
      anyStarted = true;
      setRunningIds((prev) => new Set(prev).add(instance.id));
      refreshRunningAccounts();
    }
    if (failures.length && !anyStarted) {
      setStatus(isRunning ? 'running' : 'error');
      setError(failures[0]);
      if (isRunning) await wmAlert(`Не удалось запустить аккаунт: ${failures[0]}`);
      return;
    }
    if (!anyStarted && failures.length) {
      setStatus('error');
      setError(failures[0]);
      return;
    }
    if (anyStarted) setAccountMenuOpen(false);
    if (!anyStarted && !failures.length) setStatus(isRunning ? 'running' : 'idle');
  }

  // Arriving here from a "recent world/server" entry — jump straight into
  // launching it instead of waiting for the user to hit Play. Guarded by
  // reference so re-renders (or navigating to the same instance again with a
  // fresh quickPlay object) don't repeat a launch that's already underway.
  useEffect(() => {
    if (initialQuickPlay && initialQuickPlay !== consumedQuickPlayRef.current && account && !isRunning) {
      consumedQuickPlayRef.current = initialQuickPlay;
      handlePlay(initialQuickPlay);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuickPlay, account]);

  async function handleStop() {
    await window.api.instances.stop(instance.id);
  }

  async function handleDelete() {
    setMenuOpen(false);
    if (!await wmConfirm(`Удалить «${instance.name}»? Файлы будут удалены безвозвратно.`)) return;
    try {
      await window.api.instances.delete(instance.id);
    } catch (err) {
      await wmAlert(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
      return;
    }
    onDeleted(instance.id);
  }

  const busy = status === 'preparing';

  if (viewProject) {
    return (
      <div className="instance-page">
        <ErrorBoundary key={`${viewProject.platform}:${viewProject.projectId}`}>
          <ProjectPage
            embedded
            platform={viewProject.platform}
            projectId={viewProject.projectId}
            type={viewProject.type}
            instances={[instance]}
            onBack={() => { setViewProject(null); setContentRefreshKey((k) => k + 1); }}
          />
        </ErrorBoundary>
      </div>
    );
  }

  if (finding) {
    return (
      <div className="instance-page">
        <ProjectFinder
          instance={instance}
          onClose={() => { setFinding(false); setContentRefreshKey((k) => k + 1); }}
          onInstalled={() => setContentRefreshKey((k) => k + 1)}
        />
      </div>
    );
  }

  return (
    <div className="instance-page">
      <div className="instance-hero">
        <div className="instance-hero-icon">
          {instance.icon ? <img src={instance.icon} alt="" /> : <BoxIcon width={42} height={42} />}
        </div>
        <div className="instance-hero-info">
          <h1>{instance.name}</h1>
          <div className="meta">
            <span>{instance.loader !== 'vanilla' ? `${cap(instance.loader)} ${instance.mcVersion}` : `Vanilla ${instance.mcVersion}`}</span>
            <span className="dot" />
            <span>{formatDuration(instance.totalPlaytimeMs)}</span>
            <span className="dot" />
            <span>{instance.lastPlayed ? `Последний запуск: ${formatRelativeDate(new Date(instance.lastPlayed).toISOString())}` : 'Ещё не запускалась'}</span>
          </div>
          {sizeInfo && (
            <div className="meta meta-secondary">
              <span>Вес: {formatBytes(sizeInfo.bytes)}</span>
              {(instance.loader !== 'vanilla' || sizeInfo.mods > 0) && (
                <>
                  <span className="dot" />
                  <span>
                    Модов: {sizeInfo.mods}
                    {sizeInfo.modsDisabled > 0 && ` (выключено: ${sizeInfo.modsDisabled})`}
                  </span>
                </>
              )}
            </div>
          )}
          {isRunning && (
            <div className="instance-running-row">
              <span className="instance-running-label">В игре:</span>
              {runningAccounts.length > 0 ? runningAccounts.map((row) => (
                <span className="instance-running-chip" key={row.launchId || row.pid}>
                  <span className="instance-running-name">{row.username || 'Minecraft'}</span>
                  <button
                    type="button"
                    className="instance-running-stop"
                    title={`Остановить ${row.username || 'это окно'}`}
                    aria-label={`Остановить ${row.username || 'окно'}`}
                    onClick={() => handleStopLaunch(row.launchId)}
                  >
                    <CloseIcon width={11} height={11} />
                  </button>
                </span>
              )) : (
                <span className="instance-running-chip muted">Minecraft запущен</span>
              )}
            </div>
          )}
        </div>
        <div className="instance-hero-actions">
          {isRunning && (
            <button className="btn btn-danger" onClick={handleStop} title="Остановить все окна этой сборки">
              <StopIcon width={16} height={16} /> Стоп
            </button>
          )}
          <div className="instance-play-group">
            <button
              className="btn btn-primary instance-play-main"
              onClick={() => handlePlay()}
              disabled={busy || !account || !selectedAccountIds.size}
              title={isRunning ? 'Запустить выбранный аккаунт в новом окне, не закрывая текущие' : undefined}
            >
              <PlayIcon width={16} height={16} /> {busy ? 'Подготовка…' : isRunning
                ? (selectedAccountIds.size > 1 ? `Ещё окна (${selectedAccountIds.size})` : 'Запустить ещё')
                : (selectedAccountIds.size > 1 ? `Играть (${selectedAccountIds.size})` : 'Играть')}
            </button>
            <button
              type="button"
              className={`btn btn-primary instance-play-caret ${accountMenuOpen ? 'open' : ''}`}
              title={isRunning ? 'Выбрать аккаунт для ещё одного окна' : 'Выбрать аккаунты для запуска'}
              aria-label={isRunning ? 'Выбрать аккаунт для ещё одного окна' : 'Выбрать аккаунты для запуска'}
              onClick={() => setAccountMenuOpen((v) => !v)}
              disabled={busy}
            >
              <ChevronDownIcon width={16} height={16} />
            </button>
            {accountMenuOpen && (
              <>
                <div className="play-accounts-backdrop" onClick={() => setAccountMenuOpen(false)} />
                <div className="play-accounts-pop" role="menu">
                  <div className="play-accounts-title">Аккаунты для запуска</div>
                  <div className="play-accounts-list">
                    {accounts.map((a) => {
                      const alreadyRunning = runningAccountIds.has(a.id);
                      const checked = selectedAccountIds.has(a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={checked}
                          aria-disabled={alreadyRunning}
                          disabled={alreadyRunning}
                          className={`play-account-row ${checked ? 'checked' : ''} ${alreadyRunning ? 'running' : ''}`}
                          onClick={() => toggleAccount(a.id)}
                        >
                          <span className={`play-account-check ${checked ? 'on' : ''}`}>{checked && <CheckIcon width={12} height={12} />}</span>
                          <span className="play-account-face"><AccountFace account={a} size={28} iconSize={15} /></span>
                          <span className="play-account-text">
                            <span className="play-account-name">{a.name}</span>
                            <span className="play-account-kind">{a.kind === 'microsoft' ? 'Microsoft' : a.kind === 'ely' ? 'ely.by' : 'Оффлайн'}</span>
                          </span>
                          {alreadyRunning
                            ? <span className="play-account-current">в игре</span>
                            : a.id === account?.id && <span className="play-account-current">активный</span>}
                        </button>
                      );
                    })}
                  </div>
                  <div className="play-accounts-hint">
                    {isRunning
                      ? (selectableAccounts.length
                        ? 'Отметьте аккаунт, которого ещё нет в игре — откроется ещё одно окно Minecraft, текущие окна продолжат работать.'
                        : 'Все добавленные аккаунты уже запущены в этой сборке. Добавьте ещё аккаунт в настройках.')
                      : 'Отметьте несколько аккаунтов — запустится отдельное окно Minecraft для каждого на этой же сборке.'}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary play-accounts-start"
                    onClick={() => handlePlay()}
                    disabled={!selectedAccountIds.size || busy}
                  >
                    {isRunning ? `Запустить ещё (${selectedAccountIds.size})` : `Запустить выбранные (${selectedAccountIds.size})`}
                  </button>
                </div>
              </>
            )}
          </div>
          <button
            className="btn"
            title="Визуалы мода Millida для этой сборки"
            onClick={() => openVisualsPicker({ instanceId: instance.id, name: instance.name, mcVersion: instance.mcVersion })}
          >
            <StarIcon width={16} height={16} /> Визуалы
          </button>
          <button className="btn btn-icon" title="Настройки сборки" onClick={() => setShowSettings(true)}>
            <GearIcon width={18} height={18} />
          </button>
          <div style={{ position: 'relative' }}>
            <button className="btn btn-icon" title="Ещё" onClick={() => setMenuOpen((v) => !v)}>
              <MoreVerticalIcon width={18} height={18} />
            </button>
            {menuOpen && (
              <>
                <div style={{ position: 'fixed', inset: 0, zIndex: 59 }} onClick={() => setMenuOpen(false)} />
                <div className="modal" style={{
                  position: 'absolute', top: 44, right: 0, width: 220, padding: 6, zIndex: 60,
                }}>
                  <button className="tab-bar-btn" style={{ width: '100%', justifyContent: 'flex-start' }}
                    onClick={() => { setMenuOpen(false); setTransferOpen(true); }}>
                    <SwapIcon width={16} height={16} /> Перенос настроек
                  </button>
                  <button className="tab-bar-btn" style={{ width: '100%', justifyContent: 'flex-start' }}
                    onClick={async () => {
                      setMenuOpen(false);
                      const res = await window.api.instances.openFolder(instance.id);
                      if (res && !res.ok) await wmAlert(`Не удалось открыть папку: ${res.error}`);
                    }}>
                    <FolderIcon width={16} height={16} /> Открыть папку
                  </button>
                  <button className="tab-bar-btn" style={{ width: '100%', justifyContent: 'flex-start', color: 'var(--danger)' }}
                    onClick={handleDelete}>
                    <TrashIcon width={16} height={16} /> Удалить сборку
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {!account && <div className="error-text" style={{ marginBottom: 14 }}>Войдите в аккаунт в Настройках перед запуском.</div>}

      {crash && !isRunning && (
        <CrashPanel
          instance={instance}
          crash={crash}
          onDismiss={dismissCrash}
          onInstanceChanged={onRenamed}
          onFindMods={() => { dismissCrash(); setFinding(true); }}
          onModsChanged={() => setContentRefreshKey((k) => k + 1)}
          onOpenLog={() => setTab('log')}
        />
      )}

      <div className="tab-bar">
        {tabOrder.map((id) => (
          <button key={id} className={`tab-bar-btn ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)} {...tabProps(id)}>
            {id === 'content' && instance.loader === 'horizon' ? 'Моды' : TABS.find((t) => t.id === id).label}
          </button>
        ))}
      </div>

      {tab === 'content' && instance.loader === 'horizon' && <HorizonModsTab key={instance.id} instance={instance} />}
      {tab === 'content' && instance.loader !== 'horizon' && (
        <ContentTab
          instance={instance}
          onFindProjects={() => setFinding(true)}
          onOpenProject={(platform, projectId, type) => setViewProject({ platform, projectId, type })}
          refreshKey={contentRefreshKey}
        />
      )}
      {tab === 'files' && <FilesTab instance={instance} />}
      {tab === 'worlds' && <WorldsTab instance={instance} onPlay={handlePlay} busy={busy} account={account} />}
      {tab === 'log' && (
        <div className="log-tab">
          <div className="log-head-row">
            <div className="log-head-slot" ref={setLogToolbarSlot} />
            <div className="pill-tabs log-view-tabs">
              <button className="pill-tab active" type="button">Журнал</button>
            </div>
          </div>
          {busy && (
            <div>
              <div className="progress-label">{stageLabel(progress, instance)}</div>
              <div className={`progress-bar-track ${stagePercent(progress) == null ? 'indeterminate' : ''}`}>
                <div
                  className="progress-bar-fill"
                  style={stagePercent(progress) == null ? undefined : { width: `${stagePercent(progress)}%` }}
                />
              </div>
              {progress?.line && <div className="hint-text progress-line">{progress.line}</div>}
            </div>
          )}
          {error && (
            error.stale ? (
              <div className="error-text" style={{ whiteSpace: 'pre-wrap', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span>Сборка всё ещё выглядит запущенной (процесс не завершился сам собой) — играть сейчас нельзя.</span>
                <button className="btn btn-danger" onClick={() => handlePlay(error.quickPlay, true)}>
                  Завершить и запустить заново
                </button>
              </div>
            ) : (
              <div className="error-text" style={{ whiteSpace: 'pre-wrap' }}>{error}</div>
            )
          )}
          <LogTab
            instance={instance}
            liveText={logSnap.text}
            liveBase={logSnap.base}
            launchKey={launchKey}
            toolbarSlot={logToolbarSlot}
            emptyMessage="Здесь появятся логи после запуска сборки."
          />
        </div>
      )}

      {showSettings && (
        <InstanceSettingsModal
          instance={instance}
          onClose={() => setShowSettings(false)}
          onRenamed={onRenamed}
          onInstallChanged={onRenamed}
          onDeleted={onDeleted}
          onDuplicated={onDuplicated}
          onOpenTransfer={() => { setShowSettings(false); setTransferOpen(true); }}
        />
      )}

      {transferOpen && (
        <SettingsTransferModal instance={instance} onClose={() => setTransferOpen(false)} />
      )}
    </div>
  );
}

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
