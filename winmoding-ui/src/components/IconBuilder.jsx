import { Fragment, useState } from 'react';
import { PaletteIcon, ChevronDownIcon, RefreshIcon, CheckIcon } from './Icons.jsx';
import {
  backgroundOptions, symbolOptions, vanillaSymbolStartIndex,
  findBackground, findSymbol, backgroundCss, randomIconPair,
  loadRecentIconConfigs, pushRecentIconConfig, bakeIconPng,
} from '../utils/iconGenerator.js';

// Icon generator restored from old WinModing / AstralRinth: gradient background + symbol,
// live preview, random ("Удивить") and recent combinations.
export default function IconBuilder({
  value, onChange, preview, onApply, disabled = false, title = 'Сгенерировать иконку', showPreview = true,
}) {
  const [recents, setRecents] = useState(loadRecentIconConfigs);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState(null);
  const bg = findBackground(value?.backgroundId);
  const sym = findSymbol(value?.symbolId);
  const gradient = backgroundCss(bg);
  const locked = disabled || applying;

  function pick(next) {
    setApplyError(null);
    onChange?.(next);
  }

  function surprise() {
    pick(randomIconPair());
  }

  function applyRecent(item) {
    pick({ backgroundId: findBackground(item.background).id, symbolId: findSymbol(item.symbol).id });
  }

  async function apply() {
    if (!onApply || locked) return;
    setApplying(true);
    setApplyError(null);
    try {
      const config = { backgroundId: bg.id, symbolId: sym.id };
      const dataUrl = await bakeIconPng(config);
      await onApply(dataUrl, config);
      setRecents(pushRecentIconConfig(config));
    } catch (e) {
      setApplyError(e?.message || 'Не удалось сохранить иконку.');
    } finally {
      setApplying(false);
    }
  }

  return (
    <details
      className="settings-icon-builder"
      onToggle={(e) => {
        if (!e.currentTarget.open) return;
        const el = e.currentTarget;
        requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
      }}
    >
      <summary className="settings-icon-builder-toggle">
        <PaletteIcon width={18} height={18} aria-hidden="true" />
        <span>{title}</span>
        <ChevronDownIcon className="settings-icon-builder-chevron" width={16} height={16} aria-hidden="true" />
      </summary>
      <div className="icon-gen">
        <div className={`icon-gen-preview-row${showPreview ? '' : ' icon-gen-preview-row--compact'}`}>
        {showPreview && (preview ? (
          <img className="icon-gen-preview-lg" src={preview} alt="Предпросмотр иконки" />
        ) : (
          <span className="icon-gen-preview-lg icon-gen-css" style={{ backgroundImage: gradient }}>
            <img src={sym.src} alt="" />
          </span>
        ))}
        {showPreview && (
          <>
            <span className="icon-gen-preview-sm icon-gen-css" style={{ backgroundImage: gradient }}>
              <img src={sym.src} alt="" />
            </span>
            <span className="icon-gen-preview-xs icon-gen-css" style={{ backgroundImage: gradient }}>
              <img src={sym.src} alt="" />
            </span>
          </>
        )}
        <div className="icon-gen-head-text">
            <span className="icon-gen-current">{bg.name} · {sym.name}</span>
            <button type="button" className="btn icon-gen-random" onClick={surprise} disabled={locked}>
              <RefreshIcon width={14} height={14} /> Удивить
            </button>
          </div>
        </div>

        <div className="icon-gen-section">
          <div className="settings-block-label">Фон</div>
          <div className="icon-gen-bgs" role="group" aria-label="Цвет фона">
            {backgroundOptions.map((b) => {
              const active = bg.id === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  className={`icon-gen-bg ${active ? 'active' : ''}`}
                  style={{ backgroundImage: backgroundCss(b) }}
                  title={b.name}
                  aria-label={b.name}
                  aria-pressed={active}
                  disabled={locked}
                  onClick={() => pick({ backgroundId: b.id, symbolId: sym.id })}
                >
                  {active && <CheckIcon width={12} height={12} />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="icon-gen-section">
          <div className="settings-block-label">Символ</div>
          <div className="icon-gen-symbols" role="group" aria-label="Символ иконки">
            {symbolOptions.map((s, i) => (
              <Fragment key={s.id}>
                {i === vanillaSymbolStartIndex && <span className="icon-gen-split" aria-hidden="true" />}
                <button
                  type="button"
                  className={`icon-gen-symbol ${sym.id === s.id ? 'active' : ''}`}
                  title={s.name}
                  aria-label={s.name}
                  aria-pressed={sym.id === s.id}
                  disabled={locked}
                  onClick={() => pick({ backgroundId: bg.id, symbolId: s.id })}
                >
                  <img src={s.src} alt="" loading="lazy" />
                </button>
              </Fragment>
            ))}
          </div>
        </div>

        {recents.length > 0 && (
          <div className="icon-gen-section">
            <div className="settings-block-label">Недавние</div>
            <div className="icon-gen-recents">
              {recents.map((item) => {
                const rb = findBackground(item.background);
                const rs = findSymbol(item.symbol);
                return (
                  <button
                    key={`${item.background}:${item.symbol}`}
                    type="button"
                    className="icon-gen-recent"
                    style={{ backgroundImage: backgroundCss(rb) }}
                    title={`${rb.name} · ${rs.name}`}
                    disabled={locked}
                    onClick={() => applyRecent(item)}
                  >
                    <img src={rs.src} alt="" loading="lazy" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {onApply && (
          <div className="icon-gen-actions">
            <button type="button" className="btn btn-primary" onClick={apply} disabled={locked}>
              {applying ? 'Сохранение…' : 'Применить иконку'}
            </button>
            {applyError && <span className="error-text">{applyError}</span>}
          </div>
        )}
      </div>
    </details>
  );
}
