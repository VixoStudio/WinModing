// Настройки → Интерфейс → Оформление: themes, accent colour (own colour too), background picture, glass, size and density.
// Every change is applied at once (App.jsx watches the settings) and saved.
import { useEffect, useRef, useState } from 'react';
import { ACCENT_PRESETS } from '../utils/accent.js';
import { THEMES, DEFAULT_APPEARANCE } from '../utils/theme.js';
import { wmConfirm } from '../utils/dialog.js';

// commitOnRelease: the value is applied only when the handle is let go (for things that reflow the whole window, like the
// interface size — applying while dragging made the layout jump around); otherwise it is applied live while dragging.
function Slider({
  label, value, min, max, step = 1, unit = '', onChange, disabled, commitOnRelease = false,
}) {
  const [draft, setDraft] = useState(null); // while dragging: what the handle shows
  const shown = draft ?? value;
  const release = () => {
    if (draft !== null && commitOnRelease && draft !== value) onChange(draft);
    setDraft(null);
  };
  return (
    <label className="appearance-slider">
      <span>{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={shown} disabled={disabled}
        onChange={(e) => { const v = Number(e.target.value); setDraft(v); if (!commitOnRelease) onChange(v); }}
        onPointerUp={release} onPointerCancel={release} onKeyUp={release} onBlur={release}
      />
      <output>{shown}{unit}</output>
    </label>
  );
}

const DENSITIES = [['compact', 'Компактный'], ['normal', 'Обычный'], ['roomy', 'Просторный']];

export default function AppearanceSettings({ settings, updateSetting, updateSettings }) {
  const theme = THEMES.find((t) => t.id === settings.theme) || THEMES[0];
  const accent = settings.accentColor || 'green';
  const [bgPreview, setBgPreview] = useState(null);
  const [bgError, setBgError] = useState(null);
  const colorTimer = useRef(null);

  // Preview of the chosen background in the settings (a separate object URL, so it needs no App state).
  useEffect(() => {
    let alive = true;
    let url = null;
    if (!settings.bgFile) { setBgPreview(null); return undefined; }
    window.api.appearance.getBackground().then((res) => {
      if (!alive || !res?.ok) return;
      if (res.dataUrl) { setBgPreview(res.dataUrl); return; }
      if (res.data) {
        url = URL.createObjectURL(new Blob([res.data], { type: res.mime || 'image/png' }));
        setBgPreview(url);
      }
    }).catch(() => {});
    return () => { alive = false; if (url && url.startsWith('blob:')) URL.revokeObjectURL(url); };
  }, [settings.bgFile]);

  function pickTheme(t) {
    // A theme with its own natural accent (the blue one) brings it along when the accent is still the default.
    if (accent === 'green' && t.suggestAccent !== 'green') updateSettings({ theme: t.id, accentColor: t.suggestAccent });
    else updateSetting('theme', t.id);
  }

  function pickColor(hex) {
    clearTimeout(colorTimer.current);
    colorTimer.current = setTimeout(() => updateSettings({ accentCustom: hex, accentColor: 'custom' }), 120);
  }

  async function chooseBackground() {
    setBgError(null);
    const res = await window.api.appearance.pickBackground();
    if (res?.ok) updateSettings({ bgFile: res.file });
    else if (res?.error) setBgError(res.error);
  }

  async function removeBackground() {
    await window.api.appearance.clearBackground();
    updateSettings({ bgFile: null });
  }

  // the picture behind the character on the "Игровой" home screen
  const [sceneError, setSceneError] = useState(null);
  async function chooseScene() {
    setSceneError(null);
    const res = await window.api.appearance.pickSceneBackground();
    if (res?.ok) updateSettings({ homeSceneFile: res.file });
    else if (res?.error) setSceneError(res.error);
  }
  async function removeScene() {
    await window.api.appearance.clearSceneBackground();
    updateSettings({ homeSceneFile: null });
  }

  async function reset() {
    if (!await wmConfirm('Вернуть оформление по умолчанию? Картинка фона тоже будет убрана.')) return;
    window.api.appearance.clearBackground();
    window.api.appearance.clearSceneBackground();
    updateSettings({ ...DEFAULT_APPEARANCE, homeSceneFile: null });
  }

  return (
    <>
      {settings.uiMode === 'old' && (
        <div className="ui-group">
          <div className="ui-group-title">Тема</div>
          <div className="theme-grid">
            {THEMES.map((t) => (
              <button key={t.id} type="button" className={`theme-card ${theme.id === t.id ? 'active' : ''}`} onClick={() => pickTheme(t)}>
                <div className="theme-card-preview" style={{ background: t.preview.bg }}>
                  <span className="theme-card-side" style={{ background: t.preview.panel }} />
                  <span className="theme-card-main">
                    <span className="theme-card-bar" style={{ background: t.preview.bar }} />
                    <span className="theme-card-chip" style={{ background: t.preview.panel, border: `1px solid ${t.preview.bar}` }} />
                  </span>
                </div>
                <div className="theme-card-name">{t.name}</div>
                <div className="theme-card-desc">{t.desc}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="ui-group">
        <div className="ui-group-title">Акцентный цвет</div>
        <div className="accent-picker">
          {ACCENT_PRESETS.map((p) => (
            <button
              key={p.id} type="button" className={`accent-swatch ${accent === p.id ? 'active' : ''}`}
              onClick={() => updateSetting('accentColor', p.id)} title={p.name}
            >
              <span className="accent-swatch-dot" style={{ background: `linear-gradient(135deg, ${p.accent}, ${p.accentLight})` }} />
              <span className="accent-swatch-name">{p.name}</span>
            </button>
          ))}
          <label className={`accent-swatch ${accent === 'custom' ? 'active' : ''}`} title="Свой цвет">
            <span className="accent-custom">
              <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(settings.accentCustom) ? settings.accentCustom : '#2fa86b'} onChange={(e) => pickColor(e.target.value)} />
            </span>
            <span className="accent-swatch-name">Свой</span>
          </label>
        </div>
      </div>

      <div className="ui-group">
        <div className="ui-group-title">Фон</div>
        <div className="bg-picker">
          <div className="bg-preview" style={bgPreview ? { backgroundImage: `url("${bgPreview}")` } : undefined} />
          <button className="btn" onClick={chooseBackground}>{settings.bgFile ? 'Другая картинка' : 'Выбрать картинку'}</button>
          {settings.bgFile && <button className="btn" onClick={removeBackground}>Убрать</button>}
        </div>
        {bgError && <div className="error-text" style={{ marginBottom: 8 }}>{bgError}</div>}
        {settings.bgFile && (
          <>
            <Slider label="Затемнение фона" value={settings.bgDim ?? 50} min={0} max={100} unit="%" onChange={(v) => updateSetting('bgDim', v)} />
            <Slider label="Размытие фона" value={settings.bgBlur ?? 0} min={0} max={30} unit=" px" onChange={(v) => updateSetting('bgBlur', v)} />
          </>
        )}
      </div>

      {settings.uiMode === 'old' && (
        <div className="ui-group">
          <div className="ui-group-title">Стекло</div>
          <Slider label="Прозрачность панелей" value={settings.glassOpacity ?? 50} min={0} max={100} unit="%" disabled={theme.flat} onChange={(v) => updateSetting('glassOpacity', v)} />
          <Slider label="Размытие за панелями" value={settings.glassBlur ?? 50} min={0} max={100} unit="%" disabled={theme.flat} onChange={(v) => updateSetting('glassBlur', v)} />
          {theme.flat && <div className="ui-toggle-desc">В теме «Минимализм» стекла нет: панели сплошные.</div>}
        </div>
      )}

      <div className="ui-group">
        <div className="ui-group-title">Размер и плотность</div>
        <Slider label="Размер интерфейса" value={settings.uiScale ?? 100} min={80} max={130} step={5} unit="%" commitOnRelease onChange={(v) => updateSetting('uiScale', v)} />
        <div className="pill-tabs" style={{ marginTop: 8 }}>
          {DENSITIES.map(([id, label]) => (
            <button key={id} className={`pill-tab ${(settings.density || 'normal') === id ? 'active' : ''}`} onClick={() => updateSetting('density', id)}>{label}</button>
          ))}
        </div>
      </div>

      <div className="ui-group">
        <button className="btn" onClick={reset}>Сбросить оформление</button>
      </div>
    </>
  );
}
