// Окно выбора визуалов мода Millida (адаптировано из millida/launcher, GPL-3.0).
// Открывается из настроек любого интерфейса и со страниц сборки; закрывается крестиком,
// клавишей Esc, кликом по фону и кнопкой «Не сейчас». Для работы визуалов лаунчер
// сам устанавливает официальный мод Millida (jar с cdn.millida.net, проверка SHA-256).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon, CheckIcon } from './Icons.jsx';
import {
  PRESET_META,
  PRESET_ORDER,
  presetFits,
  presetTitle,
  preloadVisualsAssets,
  closeVisualsPicker,
  keepVisuals,
  pickVisuals,
  resetVisualsPreset,
  setVisualsOffer,
  setVisualsPreset,
  switchVersionFor,
  useMillidaMod,
  useVisualsChoices,
  useVisualsPickerState,
} from '../utils/visualsPreset.js';
import './visuals-picker.css';

export default function VisualsPickerHost({ instances = [], onOpenInstance }) {
  const picker = useVisualsPickerState();
  const choices = useVisualsChoices();
  const dialogRef = useRef(null);
  const open = !!picker;
  const targetId = picker?.target?.instanceId || null;
  const mod = useMillidaMod(targetId, open);
  const [installing, setInstalling] = useState(false);
  const [actionError, setActionError] = useState(null);

  // Риги небольшие (три WebP ~18 КБ), но подгружаем их заранее в простое,
  // чтобы первое открытие окна визуалов не показывало пустые плитки.
  useEffect(() => {
    if (open) { preloadVisualsAssets(); return undefined; }
    if (typeof window === 'undefined') return undefined;
    if (typeof window.requestIdleCallback === 'function') {
      const idle = window.requestIdleCallback(() => preloadVisualsAssets(), { timeout: 2500 });
      return () => window.cancelIdleCallback?.(idle);
    }
    const timer = window.setTimeout(preloadVisualsAssets, 700);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeVisualsPicker();
      }
    }
    document.addEventListener('keydown', onKey, true);
    const timer = window.setTimeout(() => {
      const first = dialogRef.current?.querySelector('.vp-close') || dialogRef.current?.querySelector('button');
      try { first?.focus(); } catch { /* ignore */ }
    }, 30);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      window.clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => { setActionError(null); }, [targetId, picker?.offer]);

  if (!picker) return null;
  const { target, offer } = picker;
  const chosen = choices[String(target.instanceId)]?.preset || null;
  const to = offer ? switchVersionFor(offer, target.mcVersion) : null;
  const matchInstance = offer && to ? (instances || []).find((i) => i.id !== target.instanceId && i.mcVersion === to) : null;
  const offerMeta = offer ? PRESET_META[offer] : null;
  const modStatus = mod.status;
  const modReady = !!modStatus?.fresh;
  const modUnsupported = !!modStatus && modStatus.supported === false;
  const busy = installing || mod.installing;
  const anyError = actionError || mod.error || null;

  async function ensureMod(instanceId = target.instanceId) {
    const isTarget = instanceId === target.instanceId;
    if (isTarget && modUnsupported) {
      throw new Error(modStatus?.reason || 'Мод Millida не поддерживает эту сборку');
    }
    if (isTarget && modReady) return modStatus;
    if (!window.api?.millidaMod) throw new Error('Установка мода Millida недоступна');
    setInstalling(true);
    setActionError(null);
    try {
      if (isTarget) return await mod.install();
      const res = await window.api.millidaMod.install(instanceId);
      if (!res?.ok) throw new Error(res?.error || 'Не удалось установить мод Millida');
      return res;
    } catch (e) {
      // Для целевой сборки ошибку установки уже показывает состояние useMillidaMod (mod.error).
      if (!isTarget) setActionError(String(e?.message || e));
      throw e;
    } finally {
      setInstalling(false);
    }
  }

  function retryMod() {
    setActionError(null);
    // Ошибка установки при переключении на другую сборку — повторяем установку для неё.
    if (actionError && offer && matchInstance) {
      if (!window.api?.millidaMod) return;
      setInstalling(true);
      window.api.millidaMod.install(matchInstance.id)
        .then((res) => { if (!res?.ok) setActionError(res?.error || 'Не удалось установить мод Millida'); })
        .catch((e) => setActionError(String(e?.message || e)))
        .finally(() => setInstalling(false));
      return;
    }
    if (mod.errorKind === 'install' || actionError) mod.install().catch(() => {});
    else mod.refresh();
  }

  async function choosePreset(preset) {
    if (busy || modUnsupported) return;
    if (switchVersionFor(preset, target.mcVersion)) { pickVisuals(target, preset); return; }
    try {
      await ensureMod();
      pickVisuals(target, preset);
    } catch { /* ошибка показывается в плашке мода */ }
  }

  async function keepOffer(preset) {
    if (busy || modUnsupported) return;
    try {
      await ensureMod();
      keepVisuals(target, preset);
    } catch { /* ошибка показывается в плашке мода */ }
  }

  async function switchOffer(preset) {
    if (!matchInstance || busy || modUnsupported) return;
    try {
      await ensureMod(matchInstance.id);
      setVisualsPreset(matchInstance.id, preset);
      closeVisualsPicker();
      onOpenInstance?.(matchInstance.id);
    } catch { /* ошибка показывается в плашке мода */ }
  }

  const needsFabricApi = !!modStatus && modStatus.fabricApi === false
    && (modStatus.loader === 'fabric' || modStatus.loader === 'quilt');
  let modText = 'Мод Millida не проверен';
  if (busy) modText = `Скачиваю и устанавливаю мод Millida${needsFabricApi ? ' и Fabric API' : ''}${modStatus?.version ? ` ${modStatus.version}` : ''}…`;
  else if (mod.loading) modText = 'Проверяю мод Millida…';
  else if (anyError) modText = `Мод Millida: ${anyError}`;
  else if (modUnsupported) modText = `Визуалы не сработают: ${modStatus.reason}`;
  else if (modReady) modText = `Мод Millida ${modStatus.version} установлен — набор применится в игре`;
  else if (modStatus) {
    const bytes = (modStatus.installed ? 0 : Number(modStatus.size || 0)) + (needsFabricApi ? 2_500_000 : 0);
    const mb = Math.max(1, Math.round(bytes / 1048576));
    const suffix = `(≈ ${mb} МБ)`;
    modText = modStatus.reason.includes('МБ') ? modStatus.reason : `${modStatus.reason} ${suffix}`;
  }
  const modClass = busy ? 'is-busy' : (anyError || modUnsupported) ? 'is-warn' : modReady ? 'is-ready' : 'is-missing';

  return createPortal(
    <div
      className="vp-overlay"
      onMouseDown={(e) => { if (e.target === e.currentTarget) closeVisualsPicker(); }}
    >
      <div
        className={`vp-dialog ${offer ? 'is-offer' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="vp-title"
        aria-busy={busy || undefined}
        ref={dialogRef}
        tabIndex={-1}
      >
        <button type="button" className="vp-close" onClick={closeVisualsPicker} aria-label="Закрыть" title="Закрыть (Esc)">
          <CloseIcon width={18} height={18} />
        </button>

        <div className={`vp-mod ${modClass}`} role="status" aria-live="polite">
          <span className="vp-mod-dot" aria-hidden="true" />
          <span className="vp-mod-text">{modText}</span>
          {anyError && !busy && (
            <button type="button" className="vp-mod-retry" onClick={retryMod}>Повторить</button>
          )}
        </div>

        {offer && offerMeta ? (
          <div className="vp-offer">
            <span className={`vp-tile vp-mini vp-${offer}`} aria-hidden="true">
              <img className="vp-rig" src={offerMeta.rig} width={offerMeta.w} height={offerMeta.h} alt="" draggable={false} decoding="async" />
              <span className="vp-foot"><b>{offerMeta.title}</b></span>
            </span>
            <div className="vp-offer-body">
              <span className="vp-kicker">Визуалы · мод Millida</span>
              <h2 id="vp-title">{presetTitle(offer)} не для {target.mcVersion || 'этой версии'}</h2>
              <p className="vp-sub">
                {matchInstance
                  ? `Можно переключиться на сборку «${matchInstance.name}» (Minecraft ${matchInstance.mcVersion}) — набор включится при её следующем запуске.`
                  : `Подходящей сборки${to ? ` ${to}` : ''} пока нет. Можно включить набор как есть — мод применит то, что умеет, — или создать сборку${to ? ` ${to}` : ''}.`}
              </p>
              <div className="vp-bar vp-offer-bar">
                {matchInstance && (
                  <button
                    type="button" className="vp-btn vp-btn-primary"
                    disabled={busy || modUnsupported}
                    title={modUnsupported ? modStatus?.reason : undefined}
                    onClick={() => switchOffer(offer)}
                  >
                    {busy ? 'Устанавливаю мод…' : `Переключить на ${matchInstance.mcVersion}`}
                  </button>
                )}
                <button
                  type="button" className={`vp-btn ${matchInstance ? 'vp-btn-ghost' : 'vp-btn-primary'}`}
                  disabled={busy || modUnsupported}
                  title={modUnsupported ? modStatus?.reason : undefined}
                  onClick={() => keepOffer(offer)}
                >
                  {busy ? 'Устанавливаю мод…' : 'Оставить и включить'}
                </button>
                <button type="button" className="vp-btn vp-btn-ghost" disabled={busy} onClick={() => setVisualsOffer(null)}>
                  ← Назад
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="vp-head">
              <span className="vp-kicker">Визуалы · мод Millida</span>
              <h2 id="vp-title">Визуалы под {target.name}</h2>
              <p className="vp-sub">
                Minecraft {target.mcVersion || '—'} · набор применится при следующем запуске сборки и отменяется в игре
              </p>
            </div>
            <div className="vp-tiles">
              {PRESET_ORDER.map((p) => {
                const meta = PRESET_META[p];
                const on = chosen === p;
                const fits = presetFits(p, target.mcVersion);
                return (
                  <button
                    key={p}
                    type="button"
                    className={`vp-tile vp-${p} ${on ? 'on' : ''}`}
                    aria-pressed={on}
                    disabled={busy || modUnsupported}
                    title={modUnsupported ? modStatus?.reason : undefined}
                    onClick={() => choosePreset(p)}
                  >
                    <img className="vp-rig" src={meta.rig} width={meta.w} height={meta.h} alt="" draggable={false} decoding="async" />
                    {(meta.range || on) && (
                      <span className="vp-top">
                        {on && <span className="vp-on" aria-hidden="true"><CheckIcon width={14} height={14} /></span>}
                        {meta.range && <span className={`vp-tag ${fits ? '' : 'off'}`}>{meta.range}</span>}
                      </span>
                    )}
                    <span className="vp-foot">
                      <b>{meta.title}</b>
                      <small>{meta.caption}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="vp-bar">
              <button type="button" className="vp-btn vp-btn-ghost" onClick={closeVisualsPicker}>Не сейчас</button>
              {chosen && (
                <button
                  type="button"
                  className="vp-btn vp-btn-ghost"
                  disabled={busy}
                  onClick={() => { resetVisualsPreset(target.instanceId); closeVisualsPicker(); }}
                >
                  Сбросить выбор
                </button>
              )}
              <span className="vp-note">
                Включится при следующем «Играть» · можно отменить в игре
                <small>{busy
                  ? (needsFabricApi ? 'Скачиваю мод Millida и Fabric API — подождите немного…' : 'Скачиваю мод Millida — подождите немного…')
                  : modReady
                    ? 'Мод Millida прочитает config/millida-preset.json и удалит его'
                    : 'Мод Millida (и Fabric API для Fabric/Quilt) установится сам и прочитает config/millida-preset.json при запуске'}</small>
              </span>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
