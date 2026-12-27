// Настройки → Интерфейс.
// 1) Интерфейс (Библиотека / Игровой / Лаунчер) — полный стиль всего лаунчера.
// 2) Оформление — режим/тема/стекло для «Библиотеки» или акцент для «Игрового»/«Лаунчера».
// 3) Фон (Библиотека) или фон за персонажем (Игровой).
// 4) Размер и движение  5) Элементы интерфейса  6) Порядок и клавиши  7) Сброс.
import { useEffect, useRef, useState } from 'react';
import { ACCENT_PRESETS } from '../utils/accent.js';
import { THEMES, DEFAULT_APPEARANCE, interfaceOf } from '../utils/theme.js';
import { wmConfirm } from '../utils/dialog.js';
import { ORDER_RESET_EVENT } from '../utils/useOrder.js';
import { DEFAULT_KEYBINDINGS } from '../utils/keybind.js';
import { CheckIcon } from './Icons.jsx';
import HomePreview from './HomePreview.jsx';
import { INTERFACE_CHOICES } from './InterfaceChoice.jsx';
import { Slider, KeybindRecorder } from './SettingsControls.jsx';

const DENSITIES = [['compact', 'Компактный'], ['normal', 'Обычный'], ['roomy', 'Просторный']];

const INTERFACE_NOTES = {
  play: 'Игровой интерфейс — это единый ночной стиль: сцена и мятное стекло на всех страницах, включая настройки. Промо-блоки, «итоги года» и реклама отключены.',
  legacy: 'Интерфейс «Лаунчер» — единый солнечный стиль: пейзаж, тёмное стекло и зелёные кнопки на всех страницах, включая настройки. Без рекламы, баннеров и сторонних серверов.',
  library: 'Классический интерфейс с боковым меню и темами. Здесь доступны все режимы оформления и свои обои.',
};

function flag(key, defaultOn) {
  return { key, get: (s) => (defaultOn ? s[key] !== false : !!s[key]), set: (checked) => checked };
}

const INTERFACE_GROUPS = [
  {
    title: 'Что показывать',
    desc: 'Видимость разделов и блоков. Сами разделы остаются в лаунчере — их можно вернуть в любой момент.',
    items: [
      { ...flag('showRecent', true), label: 'Недавние миры и серверы', desc: 'Блок «Недавние» на экране «Библиотека».' },
      { ...flag('showSearchPage', true), label: 'Страница «Поиск»', desc: 'Поиск сборок и модов на Modrinth и CurseForge.' },
      { ...flag('showStatsTab', true), label: 'Вкладка «Статистика»', desc: 'Время в игре, график по дням и календарь активности.' },
    ],
  },
  {
    title: 'Карточки сборок',
    desc: 'Что показывать на плитках в библиотеке.',
    items: [
      { ...flag('showPlayButton', true), label: 'Кнопка «Играть»', desc: 'Появляется при наведении на карточку сборки.' },
      { ...flag('showInstanceStats', true), label: 'Время игры', desc: 'Сколько играли и когда был последний запуск.' },
      { ...flag('showInstanceWeight', false), label: 'Вес сборки', desc: 'Размер папки сборки на диске.' },
    ],
  },
];

function AccentPicker({ accent, settings, onPick, onCustom }) {
  return (
    <div className="accent-picker ifc-accent-picker">
      {ACCENT_PRESETS.map((p) => (
        <button
          key={p.id} type="button" className={`accent-swatch ${accent === p.id ? 'active' : ''}`}
          aria-pressed={accent === p.id}
          onClick={() => onPick(p.id)} title={p.name}
        >
          <span className="accent-swatch-dot" style={{ background: `linear-gradient(135deg, ${p.accent}, ${p.accentLight})` }} />
          <span className="accent-swatch-name">{p.name}</span>
        </button>
      ))}
      <label className={`accent-swatch ${accent === 'custom' ? 'active' : ''}`} title="Свой цвет">
        <span className="accent-custom">
          <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(settings.accentCustom) ? settings.accentCustom : '#2fa86b'} onChange={(e) => onCustom(e.target.value)} />
        </span>
        <span className="accent-swatch-name">Свой</span>
      </label>
    </div>
  );
}

export default function InterfaceTab({ settings, updateSetting, updateSettings }) {
  const theme = THEMES.find((t) => t.id === settings.theme) || THEMES[0];
  const accent = settings.accentColor || 'green';
  const iface = interfaceOf(settings);
  const uiMode = settings.uiMode === 'new' ? 'new' : 'old';
  const interfaceStyle = settings.interfaceStyle === 'classic' ? 'classic' : 'liquid';

  // Смена интерфейса — большое изменение: сначала выбираем карточку,
  // затем применяем кнопкой, чтобы экран настроек не менялся на полуслове.
  const [pendingIface, setPendingIface] = useState(iface);
  useEffect(() => { setPendingIface(iface); }, [iface]);

  const [bgPreview, setBgPreview] = useState(null);
  const [bgError, setBgError] = useState(null);
  const [sceneError, setSceneError] = useState(null);
  const [scenePreview, setScenePreview] = useState(null);
  const colorTimer = useRef(null);

  // Превью фоновой картинки (отдельный object URL, чтобы не тащить всё в App).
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

  useEffect(() => {
    let alive = true;
    if (!settings.homeSceneFile) { setScenePreview(null); return undefined; }
    window.api.appearance.getSceneBackground?.().then((res) => {
      if (alive && res?.ok && res.dataUrl) setScenePreview(res.dataUrl);
    }).catch(() => {});
    return () => { alive = false; };
  }, [settings.homeSceneFile]);

  useEffect(() => () => clearTimeout(colorTimer.current), []);

  function pickTheme(t) {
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

  async function chooseScene() {
    setSceneError(null);
    const res = await window.api.appearance.pickSceneBackground?.();
    if (res?.ok) updateSettings({ homeSceneFile: res.file, homeScene: true });
    else if (res?.error) setSceneError(res.error);
  }

  async function removeScene() {
    await window.api.appearance.clearSceneBackground?.();
    updateSettings({ homeSceneFile: null });
  }

  function resetOrder() {
    window.api.settings.set({ sidebarOrder: [], instanceTabOrder: [] });
    window.dispatchEvent(new Event(ORDER_RESET_EVENT));
  }

  function applyInterface(id) {
    updateSettings({ homeLayout: id, homeLayoutChosen: true });
  }

  async function resetAppearance() {
    const text = iface === 'library'
      ? 'Вернуть оформление по умолчанию? Тема, акцент, стекло, фон и размер вернутся к исходным. Выбранный интерфейс, аватар, элементы и разделы сохранятся.'
      : iface === 'play'
        ? 'Сбросить оформление к значениям по умолчанию? Акцент, масштаб, плотность, анимации и фон за персонажем вернутся к исходным. Выбранный интерфейс, аватар и разделы сохранятся.'
        : 'Сбросить оформление к значениям по умолчанию? Акцент, масштаб, плотность, анимации и фон вернутся к исходным. Выбранный интерфейс, аватар и разделы сохранятся.';
    if (!await wmConfirm(text)) return;
    window.api.appearance.clearBackground();
    window.api.appearance.clearSceneBackground();
    updateSettings({
      ...DEFAULT_APPEARANCE,
      avatarMode: settings.avatarMode || DEFAULT_APPEARANCE.avatarMode,
      homeLayout: iface,
      homeLayoutChosen: true,
      homeScene: true,
      homeSceneFile: null,
    });
  }

  const isLibrary = iface === 'library';

  return (
    <section className="ifc">
      <div className="ifc-intro">
        <h2 className="settings-panel-title">Интерфейс</h2>
        <p className="settings-panel-sub">Интерфейс — это полный стиль лаунчера: главный экран, панели, кнопки, фоны и страницы настроек. Выберите один из трёх и нажмите «Применить интерфейс» — стиль сменится сразу после подтверждения.</p>
      </div>

      {/* 1. Интерфейс */}
      <div className="ifc-card">
        <div className="ifc-card-head">
          <div>
            <h3 className="ifc-card-title">Интерфейс</h3>
            <p className="ifc-card-sub">Каждый интерфейс полностью независим по стилю и имеет одинаковый набор разделов и функций. Сейчас выбран «{INTERFACE_CHOICES.find((o) => o.id === iface)?.name}».</p>
          </div>
        </div>
        <div className="hsl-grid">
          {INTERFACE_CHOICES.map((o) => (
            <button
              key={o.id}
              type="button"
              className={`hsl-card ${pendingIface === o.id ? 'active' : ''}`}
              aria-pressed={pendingIface === o.id}
              onClick={() => setPendingIface(o.id)}
            >
              <HomePreview id={o.id} />
              <div className="hsl-info">
                <div className="hsl-name-row">
                  <span className="hsl-name">{o.name}</span>
                  <span className={`hsl-badge ${o.badge === 'Новое' ? 'is-new' : ''}`}>{o.badge}</span>
                  {iface === o.id && <span className="hsl-badge hsl-badge-now">сейчас</span>}
                  {pendingIface === o.id && <span className="hsl-check" aria-hidden="true"><CheckIcon width={13} height={13} /></span>}
                </div>
                <div className="hsl-desc">{o.desc}</div>
              </div>
            </button>
          ))}
        </div>
        {pendingIface !== iface ? (
          <div className="ifc-apply-bar">
            <span>
              Выбран интерфейс «{INTERFACE_CHOICES.find((o) => o.id === pendingIface)?.name}». Он применится ко всему лаунчеру, включая этот экран настроек.
            </span>
            <button type="button" className="btn btn-primary" onClick={() => applyInterface(pendingIface)}>
              Применить интерфейс
            </button>
          </div>
        ) : (
          <div className="ifc-note">{INTERFACE_NOTES[iface]}</div>
        )}
      </div>

      {/* 2. Оформление */}
      <div className="ifc-card">
        <div className="ifc-card-head">
          <div>
            <h3 className="ifc-card-title">Оформление</h3>
            <p className="ifc-card-sub">
              {isLibrary ? 'Режим, цветовая тема, акцент и стекло. Меняются сразу на всех экранах «Библиотеки».' : 'Акцентный цвет и детали, которые подстраиваются под выбранный интерфейс.'}
            </p>
          </div>
        </div>

        {isLibrary && (
          <>
            <div className="ifc-field">
              <div className="ifc-label">Режим <span className="ifc-label-hint">только для интерфейса «Библиотека»</span></div>
              <div className="uim-picker">
                <button type="button" className={`uim-card ${uiMode === 'old' ? 'active' : ''}`} aria-pressed={uiMode === 'old'} onClick={() => updateSetting('uiMode', 'old')}>
                  <div className="uim-preview emerald" aria-hidden="true"><span className="uim-side" /><span className="uim-bar" /><span className="uim-chip" /></div>
                  <div className="uim-text">
                    <div className="uim-name">Изумруд <span className="uim-tag">полный</span></div>
                    <div className="uim-desc">Зелёные полупрозрачные панели с бликами и градиентами. Доступны темы, стекло и свои обои.</div>
                  </div>
                </button>
                <button type="button" className={`uim-card ${uiMode === 'new' ? 'active' : ''}`} aria-pressed={uiMode === 'new'} onClick={() => updateSetting('uiMode', 'new')}>
                  <div className="uim-preview graphite" aria-hidden="true"><span className="uim-side" /><span className="uim-bar" /><span className="uim-chip" /></div>
                  <div className="uim-text">
                    <div className="uim-name">Графит <span className="uim-tag">минимализм</span></div>
                    <div className="uim-desc">Тёмные матовые панели и один акцентный цвет. Спокойный вид без стекла и градиентов.</div>
                  </div>
                </button>
              </div>
            </div>

            {uiMode === 'old' && (
              <>
                <div className="ifc-field">
                  <div className="ifc-label">Отделка панелей</div>
                  <div className="ifc-seg" role="group" aria-label="Отделка панелей">
                    <button type="button" className={`ifc-seg-btn ${interfaceStyle === 'liquid' ? 'active' : ''}`} aria-pressed={interfaceStyle === 'liquid'} onClick={() => updateSetting('interfaceStyle', 'liquid')}>
                      <span className="ifc-seg-swatch liquid" aria-hidden="true" />
                      <span><b>Жидкое стекло</b><i>прозрачные панели с бликами</i></span>
                    </button>
                    <button type="button" className={`ifc-seg-btn ${interfaceStyle === 'classic' ? 'active' : ''}`} aria-pressed={interfaceStyle === 'classic'} onClick={() => updateSetting('interfaceStyle', 'classic')}>
                      <span className="ifc-seg-swatch classic" aria-hidden="true" />
                      <span><b>Классический</b><i>плотные тёмные панели без размытия</i></span>
                    </button>
                  </div>
                </div>

                <div className="ifc-field">
                  <div className="ifc-label">Цветовая тема</div>
                  <div className="theme-grid ifc-theme-grid">
                    {THEMES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`theme-card ${theme.id === t.id ? 'active' : ''}`}
                        aria-pressed={theme.id === t.id}
                        onClick={() => pickTheme(t)}
                      >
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
              </>
            )}
          </>
        )}

        {!isLibrary && (
          <div className="ifc-note">
            {iface === 'play'
              ? 'Ночной фон, мятное стекло, подсветка и типографика подбираются автоматически. Акцент меняет цвет кнопок, ссылок и свечения.'
              : 'Солнечный пейзаж, тёмное стекло и фирменная зелёная кнопка «Играть» подбираются автоматически. Акцент меняет подсветку ссылок и активных элементов.'}
          </div>
        )}

        <div className="ifc-field">
          <div className="ifc-label">Акцентный цвет <span className="ifc-label-hint">{isLibrary ? 'кнопки, ссылки, выделения' : iface === 'play' ? 'кнопки, свечение, выделения' : 'ссылки, активные вкладки'}</span></div>
          <AccentPicker accent={accent} settings={settings} onPick={(id) => updateSetting('accentColor', id)} onCustom={pickColor} />
        </div>

        {isLibrary && uiMode === 'old' && (
          <div className="ifc-field">
            <div className="ifc-label">Стекло</div>
            <div className="ifc-sliders">
              <Slider label="Прозрачность панелей" value={settings.glassOpacity ?? 50} min={0} max={100} unit="%" disabled={theme.flat} onChange={(v) => updateSetting('glassOpacity', v)} />
              <Slider label="Размытие за панелями" value={settings.glassBlur ?? 50} min={0} max={100} unit="%" disabled={theme.flat} onChange={(v) => updateSetting('glassBlur', v)} />
            </div>
            {theme.flat && <div className="ifc-field-hint">В теме «Минимализм» стекла нет: панели сплошные.</div>}
          </div>
        )}

        {isLibrary && uiMode === 'new' && (
          <div className="ifc-note">В режиме «Графит» темы, стекло и свои обои отключены — он выглядит одинаково аккуратно в любое время суток. Переключитесь на «Изумруд», чтобы открыть их.</div>
        )}
      </div>

      {/* 3a. Фон интерфейса «Библиотека» */}
      {isLibrary && uiMode === 'old' && (
        <div className="ifc-card">
          <div className="ifc-card-head">
            <div>
              <h3 className="ifc-card-title">Фон лаунчера</h3>
              <p className="ifc-card-sub">Своя картинка за панелями. Если не выбирать — остаётся фирменный фон темы.</p>
            </div>
          </div>
          <div className="ifc-bg-row">
            <div className="ifc-bg-preview" style={bgPreview ? { backgroundImage: `url("${bgPreview}")` } : undefined}>
              {!bgPreview && <span>Фон темы</span>}
            </div>
            <div className="ifc-bg-controls">
              <div className="ifc-bg-actions">
                <button type="button" className="btn" onClick={chooseBackground}>{settings.bgFile ? 'Другая картинка' : 'Выбрать картинку'}</button>
                {settings.bgFile && <button type="button" className="btn" onClick={removeBackground}>Убрать</button>}
              </div>
              <div className="ifc-field-hint">PNG, JPG, WebP, GIF или BMP. Картинка хранится локально в папке лаунчера.</div>
              {bgError && <div className="error-text">{bgError}</div>}
            </div>
          </div>
          {settings.bgFile && (
            <div className="ifc-sliders ifc-bg-sliders">
              <Slider label="Затемнение фона" value={settings.bgDim ?? 50} min={0} max={100} unit="%" onChange={(v) => updateSetting('bgDim', v)} />
              <Slider label="Размытие фона" value={settings.bgBlur ?? 0} min={0} max={30} unit=" px" onChange={(v) => updateSetting('bgBlur', v)} />
            </div>
          )}
        </div>
      )}

      {/* 3b. Фон за персонажем — только у «Игрового» */}
      {iface === 'play' && (
        <div className="ifc-card">
          <div className="ifc-card-head">
            <div>
              <h3 className="ifc-card-title">Фон за персонажем</h3>
              <p className="ifc-card-sub">Что показывать за 3D-персонажем на главном экране «Игрового».</p>
            </div>
          </div>
          <div className="ifc-bg-row">
            <div className="ifc-bg-preview scene" style={scenePreview ? { backgroundImage: `url("${scenePreview}")` } : undefined}>
              {!scenePreview && <span>Ночная сцена</span>}
            </div>
            <div className="ifc-bg-controls">
              <div className="ifc-bg-actions">
                <button type="button" className="btn" onClick={chooseScene}>{settings.homeSceneFile ? 'Другая картинка' : 'Выбрать картинку'}</button>
                {settings.homeSceneFile && <button type="button" className="btn" onClick={removeScene}>Убрать</button>}
              </div>
              <div className="ifc-field-hint">По умолчанию — ночные горы с сиянием, луной и звёздами. Своя картинка заменит сцену.</div>
              {sceneError && <div className="error-text">{sceneError}</div>}
            </div>
          </div>
          <label className="ifc-check-row">
            <span><b>Показывать сцену</b><i>Выключите, если нужен ровный ночной фон без пейзажа и искр.</i></span>
            <input type="checkbox" className="switch small" checked={settings.homeScene !== false} onChange={(e) => updateSetting('homeScene', e.target.checked)} />
          </label>
        </div>
      )}

      {/* 4. Размер и движение */}
      <div className="ifc-card">
        <div className="ifc-card-head">
          <div>
            <h3 className="ifc-card-title">Размер и движение</h3>
            <p className="ifc-card-sub">Масштаб всего интерфейса, плотность отступов и анимации. Работает во всех интерфейсах.</p>
          </div>
        </div>
        <Slider label="Размер интерфейса" value={settings.uiScale ?? 100} min={80} max={130} step={5} unit="%" commitOnRelease onChange={(v) => updateSetting('uiScale', v)} />
        <div className="ifc-field">
          <div className="ifc-label">Плотность</div>
          <div className="ifc-pills" role="group" aria-label="Плотность интерфейса">
            {DENSITIES.map(([id, label]) => (
              <button key={id} type="button" className={`ifc-pill ${(settings.density || 'normal') === id ? 'active' : ''}`} aria-pressed={(settings.density || 'normal') === id} onClick={() => updateSetting('density', id)}>{label}</button>
            ))}
          </div>
        </div>
        <label className="ifc-check-row">
          <span><b>Анимации</b><i>Плавные появления окон, меню и кнопок. Выключите, если хочется максимальной отзывчивости.</i></span>
          <input type="checkbox" className="switch small" checked={settings.reduceMotion !== true} onChange={(e) => updateSetting('reduceMotion', !e.target.checked)} />
        </label>
        <label className="ifc-check-row">
          <span><b>Экономить ресурсы в фоне</b><i>Когда окно свёрнуто или не в фокусе, анимации и эффекты отключаются.</i></span>
          <input type="checkbox" className="switch small" checked={settings.pauseInBackground !== false} onChange={(e) => updateSetting('pauseInBackground', e.target.checked)} />
        </label>
      </div>

      {/* 5. Элементы */}
      <div className="ifc-card">
        <div className="ifc-card-head">
          <div>
            <h3 className="ifc-card-title">Элементы интерфейса</h3>
            <p className="ifc-card-sub">Видимость разделов, карточек и выбор аватара. Одинаково доступно во всех интерфейсах.</p>
          </div>
        </div>

        <div className="ifc-field">
          <div className="ifc-label">Аватар игрока</div>
          <div className="ifc-seg ifc-seg-compact" role="group" aria-label="Аватар игрока">
            <button type="button" className={`ifc-seg-btn ${(settings.avatarMode || 'skin') !== 'classic' ? 'active' : ''}`} aria-pressed={(settings.avatarMode || 'skin') !== 'classic'} onClick={() => updateSetting('avatarMode', 'skin')}>
              <span><b>Скин аккаунта</b><i>настоящая текстура из Minecraft</i></span>
            </button>
            <button type="button" className={`ifc-seg-btn ${settings.avatarMode === 'classic' ? 'active' : ''}`} aria-pressed={settings.avatarMode === 'classic'} onClick={() => updateSetting('avatarMode', 'classic')}>
              <span><b>Стандартный</b><i>нейтральный классический аватар</i></span>
            </button>
          </div>
        </div>

        {INTERFACE_GROUPS.map((group) => (
          <div className="ifc-field" key={group.title}>
            <div className="ifc-label">{group.title} <span className="ifc-label-hint">{group.desc}</span></div>
            <div className="ui-toggle-grid ifc-toggle-grid">
              {group.items.map((item) => (
                <label className="ui-toggle ifc-toggle" key={item.key}>
                  <div className="ui-toggle-text">
                    <div className="ui-toggle-label">{item.label}</div>
                    <div className="ui-toggle-desc">{item.desc}</div>
                  </div>
                  <input type="checkbox" className="switch small" checked={item.get(settings)} onChange={(e) => updateSetting(item.key, item.set(e.target.checked))} />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 6. Порядок и клавиши */}
      <div className="ifc-card">
        <div className="ifc-card-head">
          <div>
            <h3 className="ifc-card-title">Порядок и клавиши</h3>
            <p className="ifc-card-sub">Расположение вкладок и быстрый вызов командной палитры.</p>
          </div>
        </div>
        <div className="ifc-two-col">
          <div className="ifc-inline-block">
            <div className="ifc-label">Порядок вкладок</div>
            <div className="ifc-field-hint">Перетаскивайте иконки в боковой панели и вкладки внутри сборки, чтобы поменять их местами.</div>
            <button type="button" className="btn" onClick={resetOrder}>Сбросить порядок</button>
          </div>
          <div className="ifc-inline-block">
            <div className="ifc-label">Командная палитра</div>
            <div className="ifc-field-hint">Быстрый переход к разделу или сборке. Нажмите на сочетание, чтобы изменить.</div>
            <KeybindRecorder
              value={settings.keybindings?.commandPalette || DEFAULT_KEYBINDINGS.commandPalette}
              onChange={(b) => updateSetting('keybindings', { ...settings.keybindings, commandPalette: b })}
              onReset={() => updateSetting('keybindings', { ...settings.keybindings, commandPalette: DEFAULT_KEYBINDINGS.commandPalette })}
            />
          </div>
        </div>
      </div>

      {/* 7. Сброс */}
      <div className="ifc-footer">
        <div>
          <div className="ifc-footer-title">Сбросить оформление</div>
          <div className="ifc-field-hint">
            {isLibrary
              ? 'Вернёт тему «WinModing», зелёный акцент, жидкое стекло, фон по умолчанию и размер 100%. Интерфейс, элементы и разделы останутся как выбраны.'
              : 'Сбросит акцент, масштаб, плотность и анимации к значениям по умолчанию. Интерфейс, элементы и разделы останутся как выбраны.'}
          </div>
        </div>
        <button type="button" className="btn" onClick={resetAppearance}>Сбросить оформление</button>
      </div>
    </section>
  );
}
