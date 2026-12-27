import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft, ChevronRight,
  MinimizeIcon, MaximizeIcon, CloseIcon, BoxIcon, StopIcon, PauseIcon, PlayIcon, RefreshIcon, SettingsIcon,
} from './Icons.jsx';
import AccountFace from './AccountFace.jsx';
import appIcon from '../assets/icon.png';
import { installPercent, installLabel, isActiveInstall } from '../utils/installs.js';
import { wmConfirm } from '../utils/dialog.js';

export default function TitleBar({
  title, canGoBack, canGoForward, onBack, onForward, onRefresh,
  instances = [], runningIds, preparingIds, onOpenInstance, onStopInstance, installs = [], onDismissInstall, onControlInstall,
  showPageClose = false, onPageClose,
  showQuickNav = false, account = null, avatarMode = 'skin', onOpenAccounts, onOpenSettings,
}) {
  const [, setMaximized] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const pillRef = useRef(null);
  const popRef = useRef(null);

  useEffect(() => {
    window.api.window.isMaximized().then(setMaximized);
    return window.api.window.onMaximizedChange(setMaximized);
  }, []);

  const running = instances.filter((i) => runningIds?.has(i.id));
  const starting = instances.filter((i) => preparingIds?.has(i.id) && !runningIds?.has(i.id));
  const runningCount = runningIds?.size || 0;
  const runningLabel = runningCount > 0 ? `Запущено сборок: ${runningCount}` : 'Нет запущенных сборок';
  const downloading = installs.filter(isActiveInstall);
  const shownDownload = downloading[0] || null;

  // Close on any click outside the popover (the pill itself toggles it).
  useEffect(() => {
    if (!open) return undefined;
    function onDown(e) {
      if (popRef.current?.contains(e.target) || pillRef.current?.contains(e.target)) return;
      setOpen(false);
    }
    function onKey(e) { if (e.key === 'Escape') setOpen(false); }
    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    const onBlur = () => setOpen(false);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, [open]);

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    const started = Date.now();
    try { await onRefresh?.(); } catch { /* refresh errors are not fatal */ }
    const left = Math.max(0, 650 - (Date.now() - started));
    window.setTimeout(() => setRefreshing(false), left);
  }

  function togglePopover() {
    if (!open && pillRef.current) {
      const rect = pillRef.current.getBoundingClientRect();
      setAnchor({ top: rect.bottom + 8, right: Math.max(8, window.innerWidth - rect.right) });
    }
    setOpen((v) => !v);
  }

  async function stopOne(inst) {
    if (!await wmConfirm(`Закрыть «${inst.name}»? Несохранённый прогресс в игре может пропасть.`)) return;
    onStopInstance?.(inst.id);
  }

  async function stopAll() {
    if (!await wmConfirm(`Закрыть все запущенные сборки (${running.length})? Несохранённый прогресс в играх может пропасть.`)) return;
    running.forEach((inst) => onStopInstance?.(inst.id));
  }

  return (
    <div className="titlebar">
      <div className="titlebar-left">
        <button className="nav-btn" disabled={!canGoBack} onClick={onBack} title="Назад">
          <ChevronLeft />
        </button>
        <button
          className={`nav-btn titlebar-refresh ${refreshing ? 'spinning' : ''}`}
          onClick={handleRefresh}
          disabled={refreshing}
          title="Обновить данные лаунчера"
          aria-label="Обновить"
        >
          <RefreshIcon width={18} height={18} />
        </button>
        <button className="nav-btn" disabled={!canGoForward} onClick={onForward} title="Вперёд">
          <ChevronRight />
        </button>
        <span className="titlebar-title">{title}</span>
        {showPageClose && (
          <button
            type="button"
            className="titlebar-page-close"
            onClick={onPageClose}
            title="Закрыть страницу и вернуться на главную"
            aria-label="Закрыть страницу"
          >
            <CloseIcon width={14} height={14} />
            <span>Закрыть</span>
          </button>
        )}
      </div>

      <div className="titlebar-brand">
        <img src={appIcon} alt="" />
        <span>WinModing</span>
      </div>

      <div className="titlebar-right">
        {showQuickNav && (
          <div className="titlebar-quicknav">
            <button
              type="button"
              className="titlebar-quick-btn titlebar-quick-account"
              onClick={onOpenAccounts}
              title={account ? `${account.name} — аккаунты` : 'Аккаунты'}
              aria-label="Аккаунты"
            >
              <AccountFace account={account} size={24} iconSize={15} plain={avatarMode === 'classic'} />
            </button>
            <button
              type="button"
              className="titlebar-quick-btn"
              onClick={onOpenSettings}
              title="Настройки"
              aria-label="Настройки"
            >
              <SettingsIcon width={17} height={17} />
            </button>
          </div>
        )}
        {shownDownload && (
          <button className="titlebar-install" onClick={togglePopover} title={`${shownDownload.status === 'paused' ? 'На паузе' : 'Скачивается'}: ${shownDownload.title}`}>
            <span className="titlebar-install-icon">{shownDownload.icon ? <img src={shownDownload.icon} alt="" /> : <BoxIcon width={14} height={14} />}</span>
            <span className="titlebar-install-bar">
              <span className={`progress-bar-track ${installPercent(shownDownload) == null ? 'indeterminate' : ''}`} style={{ display: 'block' }}>
                <span className="progress-bar-fill" style={installPercent(shownDownload) == null ? undefined : { width: `${installPercent(shownDownload)}%` }} />
              </span>
            </span>
            <span className="titlebar-install-pct">{installPercent(shownDownload) == null ? '…' : `${installPercent(shownDownload)}%`}</span>
            {downloading.length > 1 && <span className="titlebar-install-more">+{downloading.length - 1}</span>}
          </button>
        )}
        <button ref={pillRef} className={`status-pill clickable titlebar-running ${open ? 'open' : ''}`} onClick={togglePopover} title={runningLabel} aria-label={runningLabel} aria-expanded={open}>
          <span className={`status-dot ${runningCount > 0 ? 'active' : ''}`} />
          <span className="titlebar-running-label">{runningLabel}</span>
          <span className="titlebar-running-compact" aria-hidden="true">
            <BoxIcon width={16} height={16} />{runningCount}
          </span>
        </button>
        <div className="window-controls">
          <button onClick={() => window.api.window.minimize()} title="Свернуть"><MinimizeIcon width={18} height={18} /></button>
          <button onClick={() => window.api.window.maximizeToggle()} title="Развернуть"><MaximizeIcon width={18} height={18} /></button>
          <button className="close-btn" onClick={() => window.api.window.close()} title="Закрыть"><CloseIcon width={22} height={22} /></button>
        </div>
      </div>

      {open && anchor && createPortal(
        <div className="running-popover" ref={popRef} style={{ top: anchor.top, right: anchor.right }}>
          {running.length === 0 && starting.length === 0 && installs.length === 0 ? (
            <div className="running-popover-empty">Сейчас ничего не запущено.</div>
          ) : (
            <>
              {installs.length > 0 && <div className="running-popover-section">Скачивание</div>}
              {installs.map((inst) => (
                <div className="running-popover-row starting" key={inst.id}>
                  <div className="running-popover-icon">{inst.icon ? <img src={inst.icon} alt="" /> : <BoxIcon width={16} height={16} />}</div>
                  <div className="running-popover-main" style={{ cursor: 'default' }}>
                    <span className="running-popover-name">{inst.title}</span>
                    <span className="running-popover-sub">{inst.status === 'error' ? (inst.error || 'Ошибка') : installLabel(inst)}</span>
                    {inst.status !== 'error' && (
                      <span className="running-popover-progress">
                        <span className={`progress-bar-track ${installPercent(inst) == null ? 'indeterminate' : ''}`} style={{ display: 'block' }}>
                          <span className="progress-bar-fill" style={installPercent(inst) == null ? undefined : { width: `${installPercent(inst)}%` }} />
                        </span>
                        <span>{installPercent(inst) == null ? '' : `${installPercent(inst)}%`}</span>
                      </span>
                    )}
                  </div>
                  {inst.status === 'error' && <button className="running-popover-stop" onClick={() => onDismissInstall?.(inst.id)}>Убрать</button>}
                  {inst.status !== 'error' && (
                    <span style={{ display: 'flex', gap: 6 }}>
                      <button className="download-tile-btn" disabled={inst.status === 'cancelling'} title={inst.status === 'paused' ? 'Продолжить' : 'Пауза'} onClick={() => onControlInstall?.(inst.id, inst.status === 'paused' ? 'resume' : 'pause')}>
                        {inst.status === 'paused' ? <PlayIcon width={13} height={13} /> : <PauseIcon width={13} height={13} />}
                      </button>
                      <button className="download-tile-btn danger" disabled={inst.status === 'cancelling'} title="Отменить загрузку" onClick={async () => { if (await wmConfirm(`Отменить загрузку «${inst.title}»? Уже скачанные файлы будут удалены.`)) onControlInstall?.(inst.id, 'cancel'); }}>
                        <CloseIcon width={13} height={13} />
                      </button>
                    </span>
                  )}
                </div>
              ))}
              {running.map((inst) => (
                <div className="running-popover-row" key={inst.id}>
                  <div className="running-popover-icon">
                    {inst.icon ? <img src={inst.icon} alt="" /> : <BoxIcon width={16} height={16} />}
                  </div>
                  <button
                    className="running-popover-main"
                    title="Открыть сборку"
                    onClick={() => { setOpen(false); onOpenInstance?.(inst.id); }}
                  >
                    <span className="running-popover-name">{inst.name}</span>
                    <span className="running-popover-sub">
                      {inst.loader !== 'vanilla' ? `${inst.loader} ` : ''}{inst.mcVersion}
                    </span>
                  </button>
                  <button className="running-popover-stop" title="Закрыть игру" onClick={() => stopOne(inst)}>
                    <StopIcon width={12} height={12} /> Закрыть
                  </button>
                </div>
              ))}
              {starting.map((inst) => (
                <div className="running-popover-row starting" key={inst.id}>
                  <div className="running-popover-icon">
                    {inst.icon ? <img src={inst.icon} alt="" /> : <BoxIcon width={16} height={16} />}
                  </div>
                  <button
                    className="running-popover-main"
                    onClick={() => { setOpen(false); onOpenInstance?.(inst.id); }}
                  >
                    <span className="running-popover-name">{inst.name}</span>
                    <span className="running-popover-sub">Запускается…</span>
                  </button>
                </div>
              ))}
              {running.length > 1 && (
                <button className="running-popover-all" onClick={stopAll}>Закрыть все</button>
              )}
            </>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
