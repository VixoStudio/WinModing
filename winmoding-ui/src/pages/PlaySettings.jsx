// Настройки интерфейса «Игровой» — собственный игровой стиль без единого окна с вкладками:
// сначала меню из крупных кнопок-разделов, каждая кнопка открывает только свой раздел.
// Внутри раздела — дашборд из карточек, акцент-орбы и мятные кнопки.
import { useEffect, useRef, useState } from 'react';
import { ACCENT_PRESETS } from '../utils/accent.js';
import { DEFAULT_APPEARANCE, interfaceOf } from '../utils/theme.js';
import { wmConfirm } from '../utils/dialog.js';
import { ORDER_RESET_EVENT } from '../utils/useOrder.js';
import { DEFAULT_KEYBINDINGS } from '../utils/keybind.js';
import { MEM_STEP, MEM_FLOOR, formatMb } from '../utils/memory.js';
import { PRESET_META, modInstallLabel, modStatusLine, presetCaption, presetTitle, useMillidaMod, useVisualsTarget } from '../utils/visualsPreset.js';
import GcPicker from '../components/GcPicker.jsx';
import AccountFace from '../components/AccountFace.jsx';
import { Slider, KeybindRecorder } from '../components/SettingsControls.jsx';
import HomePreview from '../components/HomePreview.jsx';
import { INTERFACE_CHOICES } from '../components/InterfaceChoice.jsx';
import logoPng from '../assets/logo.png';
import {
  UserIcon, PaletteIcon, SettingsIcon, RefreshIcon, InfoIcon, LogOutIcon, CheckIcon,
  StarIcon, CloseIcon, ChevronLeft, ChevronRight,
} from '../components/Icons.jsx';
import './settings-play.css';

const SECTIONS = [
  {
    id: 'interface',
    label: 'Интерфейс и оформление',
    desc: 'Выбор интерфейса, акцент, масштаб, фон за персонажем, аватар, разделы, клавиши и сброс.',
    Icon: PaletteIcon,
  },
  {
    id: 'account',
    label: 'Аккаунт',
    desc: 'Активный аккаунт, управление аккаунтами и показ активности в Discord.',
    Icon: UserIcon,
  },
  {
    id: 'game',
    label: 'Игра и Java',
    desc: 'Путь к Java, оперативная память, сборщик мусора, JVM-аргументы и производительность.',
    Icon: SettingsIcon,
  },
  {
    id: 'visuals',
    label: 'Визуалы',
    desc: 'Наборы визуалов мода Millida для выбранной сборки: PvP 1.8.9, Кристаллы, Анархии и визуалы.',
    Icon: StarIcon,
  },
  {
    id: 'cloud',
    label: 'Облачная статистика',
    desc: 'Синхронизация игровых сессий по почте и кодовому слову между устройствами.',
    Icon: RefreshIcon,
  },
  {
    id: 'about',
    label: 'О лаунчере',
    desc: 'Версия лаунчера, папка сборок и открытие папки лаунчера.',
    Icon: InfoIcon,
  },
];
const DENSITIES = [['compact', 'Компактный'], ['normal', 'Обычный'], ['roomy', 'Просторный']];
const SHOW_FLAGS = [
  ['showRecent', 'Недавние миры и серверы', 'Блок «Недавние» на главном экране.'],
  ['showSearchPage', 'Страница «Поиск»', 'Поиск сборок и модов'],
  ['showStatsTab', 'Статистика', 'Время в игре и график'],
];
const CARD_FLAGS = [
  ['showPlayButton', 'Кнопка «Играть»', 'На карточке при наведении'],
  ['showInstanceStats', 'Время игры', 'Наиграно и последний запуск'],
  ['showInstanceWeight', 'Вес сборки', 'Размер папки на диске'],
];

export default function PlaySettings(ctx) {
  const {
    account, accountTypeLabel, settings, updateSetting, updateSettings, onOpenAccounts, onNavigate, handleLogout,
    javaStatus, totalMem, memCap, memDraft, setMemDraft, commitMemory,
    googleAcc, googleEmail, setGoogleEmail, googleSecret, setGoogleSecret, googleBusy, googleMsg, loginGoogle, runGoogleSync, logoutGoogle,
    appVersion, appDir, instances = [],
  } = ctx;
  const [view, setView] = useState('hub');
  const iface = interfaceOf(settings);
  // Смена интерфейса применяется только кнопкой «Применить интерфейс».
  const [pendingIface, setPendingIface] = useState(iface);
  useEffect(() => { setPendingIface(iface); }, [iface]);
  const accent = settings.accentColor || 'green';
  const accentName = accent === 'custom' ? 'Свой цвет' : (ACCENT_PRESETS.find((p) => p.id === accent)?.name || 'Изумруд');
  const visuals = useVisualsTarget(instances);
  const millidaMod = useMillidaMod(visuals.target?.id, view === 'visuals');

  const [scenePreview, setScenePreview] = useState(null);
  const [sceneError, setSceneError] = useState(null);
  const colorTimer = useRef(null);
  useEffect(() => () => clearTimeout(colorTimer.current), []);

  useEffect(() => {
    let alive = true;
    if (!settings.homeSceneFile) { setScenePreview(null); return undefined; }
    window.api.appearance.getSceneBackground?.().then((res) => {
      if (alive && res?.ok && res.dataUrl) setScenePreview(res.dataUrl);
    }).catch(() => {});
    return () => { alive = false; };
  }, [settings.homeSceneFile]);

  function pickCustomColor(hex) {
    clearTimeout(colorTimer.current);
    colorTimer.current = setTimeout(() => updateSettings({ accentCustom: hex, accentColor: 'custom' }), 120);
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
  async function browseJava() {
    const res = await window.api.java.browse?.().catch(() => null);
    if (res?.ok && res.path) updateSetting('javaPath', res.path);
  }
  function resetOrder() {
    window.api.settings.set({ sidebarOrder: [], instanceTabOrder: [] });
    window.dispatchEvent(new Event(ORDER_RESET_EVENT));
  }
  async function resetAppearance() {
    if (!await wmConfirm('Сбросить акцент, масштаб, плотность, анимации и фон за персонажем к значениям по умолчанию? Интерфейс «Игровой», аватар и разделы сохранятся.')) return;
    window.api.appearance.clearBackground?.();
    window.api.appearance.clearSceneBackground?.();
    updateSettings({
      ...DEFAULT_APPEARANCE,
      avatarMode: settings.avatarMode || DEFAULT_APPEARANCE.avatarMode,
      homeLayout: iface,
      homeLayoutChosen: true,
      homeScene: true,
      homeSceneFile: null,
    });
  }
  // Как в InterfaceTab: «Время игры» и «Кнопка „Играть“» включены по умолчанию, «Вес сборки» — выключен.
  const showFlag = (key) => (key === 'showInstanceWeight' ? !!settings[key] : settings[key] !== false);
  const activeSection = SECTIONS.find((s) => s.id === view) || null;

  return (
    <div className="ps-root">
      <div className="ps-shell">
        <header className="ps-top">
          <div className="ps-title-wrap">
            <span className="ps-kicker"><span className="ps-kicker-dot" />WinModing · Игровой</span>
            <h1>{activeSection ? activeSection.label : 'Настройки'}</h1>
            <p>
              {activeSection
                ? activeSection.desc
                : 'Игровой профиль лаунчера: ночная сцена, мятное стекло и разделы, которые открываются кнопками.'}
            </p>
          </div>
          <button
            type="button"
            className="ps-close"
            onClick={() => onNavigate?.('home')}
            title="Закрыть настройки"
            aria-label="Закрыть настройки"
          >
            <CloseIcon width={20} height={20} />
          </button>
        </header>

        <div className="ps-content">
          {view === 'hub' && (
            <div className="ps-pane">
              <div className="ps-hub-head">
                <h2>Куда пойти?</h2>
                <span>Каждая кнопка открывает только свой раздел. Вернуться к этому списку можно в любой момент.</span>
              </div>
              <div className="ps-hub-grid">
                {SECTIONS.map(({ id, label, desc, Icon }) => (
                  <button key={id} type="button" className="ps-hub-btn" onClick={() => setView(id)}>
                    <span className="ps-hub-icon"><Icon width={22} height={22} /></span>
                    <span className="ps-hub-text">
                      <b>{label}</b>
                      <i>{desc}</i>
                    </span>
                    <span className="ps-hub-arrow" aria-hidden="true"><ChevronRight width={18} height={18} /></span>
                  </button>
                ))}
              </div>
              <div className="ps-note">Нажмите на кнопку раздела — откроется только он. Крестик справа сверху закрывает настройки и возвращает на главную.</div>
            </div>
          )}

          {view !== 'hub' && (
            <div className="ps-section-bar">
              <button type="button" className="ps-btn ps-btn-ghost ps-back-btn" onClick={() => setView('hub')}>
                <ChevronLeft width={16} height={16} /> Все настройки
              </button>
              <span className="ps-section-crumb">{activeSection?.label}</span>
            </div>
          )}

          {view === 'interface' && (
            <div className="ps-pane">
              <section className="ps-block">
                <div className="ps-block-head">
                  <h2>Интерфейс лаунчера</h2>
                  <span>Три самостоятельных стиля. Выберите карточку и нажмите «Применить». В каждом доступны все разделы, сборки, настройки и моды.</span>
                </div>
                <div className="ps-iface-grid">
                  {INTERFACE_CHOICES.map((o) => (
                    <button
                      key={o.id} type="button" aria-pressed={pendingIface === o.id}
                      className={`ps-iface ${pendingIface === o.id ? 'active' : ''}`}
                      onClick={() => setPendingIface(o.id)}
                    >
                      <div className="ps-iface-preview"><HomePreview id={o.id} /></div>
                      <div className="ps-iface-name-row">
                        <span className="ps-iface-name">{o.name}</span>
                        <span className="ps-iface-badge">{o.badge}</span>
                        {iface === o.id && <span className="ps-iface-badge ps-iface-now">сейчас</span>}
                        {pendingIface === o.id && <span className="ps-iface-check"><CheckIcon width={13} height={13} /></span>}
                      </div>
                      <span className="ps-iface-desc">{o.desc}</span>
                    </button>
                  ))}
                </div>
                {pendingIface !== iface ? (
                  <div className="ps-apply-bar">
                    <span>
                      Выбран интерфейс «{INTERFACE_CHOICES.find((o) => o.id === pendingIface)?.name}». Нажмите «Применить», чтобы переключить весь лаунчер — настройки откроются уже в его стиле.
                    </span>
                    <button type="button" className="ps-btn ps-btn-primary" onClick={() => updateSettings({ homeLayout: pendingIface, homeLayoutChosen: true })}>
                      Применить интерфейс
                    </button>
                  </div>
                ) : (
                  <div className="ps-note">Игровой интерфейс — единый ночной стиль: сцена и мятное стекло на всех страницах, включая эти настройки. Рекламы и промо-блоков нет.</div>
                )}
              </section>

              <div className="ps-columns">
                <div className="ps-col">
                  <section className="ps-card">
                    <h3 className="ps-card-title">Акцент и масштаб</h3>
                    <div className="ps-label">Акцентный цвет <span className="ps-label-now">{accentName}</span></div>
                    <div className="ps-orbs">
                      {ACCENT_PRESETS.map((p) => (
                        <button
                          key={p.id} type="button" title={p.name} aria-label={p.name} aria-pressed={accent === p.id}
                          className={`ps-orb ${accent === p.id ? 'active' : ''}`}
                          style={{ '--orb-a': p.accent, '--orb-b': p.accentLight }}
                          onClick={() => updateSetting('accentColor', p.id)}
                        ><span /></button>
                      ))}
                      <label className={`ps-orb ps-orb-custom ${accent === 'custom' ? 'active' : ''}`} title="Свой цвет">
                        <input
                          type="color" aria-label="Свой цвет"
                          value={/^#[0-9a-fA-F]{6}$/.test(settings.accentCustom) ? settings.accentCustom : '#2fa86b'}
                          onChange={(e) => pickCustomColor(e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="ps-slider-wrap">
                      <Slider label="Размер интерфейса" value={settings.uiScale ?? 100} min={80} max={130} step={5} unit="%" commitOnRelease onChange={(v) => updateSetting('uiScale', v)} />
                    </div>
                    <div className="ps-field">
                      <div className="ps-label">Плотность отступов</div>
                      <div className="ps-pills">
                        {DENSITIES.map(([id, label]) => (
                          <button key={id} type="button" className={`ps-pill ${(settings.density || 'normal') === id ? 'active' : ''}`} onClick={() => updateSetting('density', id)}>{label}</button>
                        ))}
                      </div>
                    </div>
                  </section>

                  <section className="ps-card">
                    <h3 className="ps-card-title">Фон за персонажем</h3>
                    <div className="ps-scene-row">
                      <div className="ps-scene-preview" style={scenePreview ? { backgroundImage: `url("${scenePreview}")` } : undefined}>
                        {!scenePreview && <span>Ночная сцена</span>}
                      </div>
                      <div className="ps-scene-side">
                        <div className="ps-btn-row">
                          <button type="button" className="ps-btn" onClick={chooseScene}>{settings.homeSceneFile ? 'Другая картинка' : 'Выбрать картинку'}</button>
                          {settings.homeSceneFile && <button type="button" className="ps-btn ps-btn-ghost" onClick={removeScene}>Убрать</button>}
                        </div>
                        <div className="ps-hint">По умолчанию — ночные горы с сиянием, луной и звёздами. Своя картинка заменит сцену за 3D-персонажем.</div>
                        {sceneError && <div className="error-text">{sceneError}</div>}
                      </div>
                    </div>
                    <label className="ps-toggle-row">
                      <span><b>Показывать сцену</b><i>Выключите, если нужен ровный ночной фон без пейзажа и искр.</i></span>
                      <input type="checkbox" className="switch small" checked={settings.homeScene !== false} onChange={(e) => updateSetting('homeScene', e.target.checked)} />
                    </label>
                  </section>

                  <section className="ps-card">
                    <h3 className="ps-card-title">Аватар игрока</h3>
                    <div className="ps-seg" role="group" aria-label="Аватар игрока">
                      <button type="button" className={`ps-seg-btn ${(settings.avatarMode || 'skin') !== 'classic' ? 'active' : ''}`} onClick={() => updateSetting('avatarMode', 'skin')}>
                        <b>Скин аккаунта</b><i>настоящая текстура из Minecraft</i>
                      </button>
                      <button type="button" className={`ps-seg-btn ${settings.avatarMode === 'classic' ? 'active' : ''}`} onClick={() => updateSetting('avatarMode', 'classic')}>
                        <b>Стандартный</b><i>нейтральный классический аватар</i>
                      </button>
                    </div>
                  </section>
                </div>

                <div className="ps-col">
                  <section className="ps-card">
                    <h3 className="ps-card-title">Движение</h3>
                    <label className="ps-toggle-row">
                      <span><b>Анимации</b><i>Плавные появления окон, меню и кнопок.</i></span>
                      <input type="checkbox" className="switch small" checked={settings.reduceMotion !== true} onChange={(e) => updateSetting('reduceMotion', !e.target.checked)} />
                    </label>
                    <label className="ps-toggle-row">
                      <span><b>Экономить ресурсы в фоне</b><i>Когда окно свёрнуто или не в фокусе, анимации и эффекты отключаются.</i></span>
                      <input type="checkbox" className="switch small" checked={settings.pauseInBackground !== false} onChange={(e) => updateSetting('pauseInBackground', e.target.checked)} />
                    </label>
                  </section>

                  <section className="ps-card">
                    <h3 className="ps-card-title">Элементы интерфейса</h3>
                    <div className="ps-label">Разделы</div>
                    <div className="ps-toggles">
                      {SHOW_FLAGS.map(([key, label, desc]) => (
                        <label className="ps-toggle-row" key={key}>
                          <span><b>{label}</b><i>{desc}</i></span>
                          <input type="checkbox" className="switch small" checked={showFlag(key)} onChange={(e) => updateSetting(key, e.target.checked)} />
                        </label>
                      ))}
                    </div>
                    <div className="ps-label ps-label-gap">Карточки сборок</div>
                    <div className="ps-toggles">
                      {CARD_FLAGS.map(([key, label, desc]) => (
                        <label className="ps-toggle-row" key={key}>
                          <span><b>{label}</b><i>{desc}</i></span>
                          <input type="checkbox" className="switch small" checked={showFlag(key)} onChange={(e) => updateSetting(key, e.target.checked)} />
                        </label>
                      ))}
                    </div>
                  </section>

                  <section className="ps-card">
                    <h3 className="ps-card-title">Порядок и клавиши</h3>
                    <div className="ps-hotkey-row">
                      <div><b>Командная палитра</b><i>Быстрый переход к разделу или сборке.</i></div>
                      <KeybindRecorder
                        value={settings.keybindings?.commandPalette || DEFAULT_KEYBINDINGS.commandPalette}
                        onChange={(b) => updateSetting('keybindings', { ...settings.keybindings, commandPalette: b })}
                        onReset={() => updateSetting('keybindings', { ...settings.keybindings, commandPalette: DEFAULT_KEYBINDINGS.commandPalette })}
                      />
                    </div>
                    <div className="ps-hotkey-row">
                      <div><b>Порядок вкладок</b><i>Иконки в меню «Библиотеки» и вкладки внутри сборки можно перетаскивать.</i></div>
                      <button type="button" className="ps-btn ps-btn-ghost" onClick={resetOrder}>Сбросить порядок</button>
                    </div>
                  </section>

                  <section className="ps-card ps-card-danger">
                    <div>
                      <h3 className="ps-card-title">Сбросить оформление</h3>
                      <div className="ps-hint">Акцент, масштаб, плотность, анимации и фон за персонажем вернутся к значениям по умолчанию. Интерфейс, аватар и разделы сохранятся.</div>
                    </div>
                    <button type="button" className="ps-btn ps-btn-ghost" onClick={resetAppearance}>Сбросить</button>
                  </section>
                </div>
              </div>
            </div>
          )}

          {view === 'account' && (
            <div className="ps-pane ps-pane-narrow">
              <section className="ps-account-card">
                {account ? (
                  <>
                    <div className="ps-acc-face"><AccountFace account={account} size={76} iconSize={32} plain={settings.avatarMode === 'classic'} /></div>
                    <div className="ps-acc-info">
                      <span className="ps-acc-label">Активный аккаунт</span>
                      <h2>{account.name}</h2>
                      <span className="ps-acc-type">{accountTypeLabel}</span>
                    </div>
                    <div className="ps-acc-actions">
                      <button type="button" className="ps-btn ps-btn-primary" onClick={onOpenAccounts}><UserIcon width={16} height={16} /> Управление аккаунтами</button>
                      <button type="button" className="ps-btn ps-btn-ghost" onClick={handleLogout}><LogOutIcon width={16} height={16} /> Выйти</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="ps-acc-info">
                      <span className="ps-acc-label">Аккаунт</span>
                      <h2>Аккаунт не добавлен</h2>
                      <span className="ps-acc-type">Microsoft, ely.by и офлайн-аккаунты добавляются в одном окне.</span>
                    </div>
                    <div className="ps-acc-actions">
                      <button type="button" className="ps-btn ps-btn-primary" onClick={onOpenAccounts}><UserIcon width={16} height={16} /> Открыть менеджер аккаунтов</button>
                    </div>
                  </>
                )}
              </section>
              <section className="ps-card">
                <h3 className="ps-card-title">Discord</h3>
                <label className="ps-toggle-row">
                  <span><b>Показывать активность в Discord</b><i>В профиле Discord будет видно, чем вы заняты: «Ищет моды», «Играет» с названием сборки и аккаунтом.</i></span>
                  <input type="checkbox" className="switch small" checked={settings.discordPresence !== false} onChange={(e) => updateSetting('discordPresence', e.target.checked)} />
                </label>
                <div className="ps-hint">Активный аккаунт используется для запуска игры и ведения статистики. Переключить аккаунт можно в окне управления аккаунтами.</div>
              </section>
            </div>
          )}

          {view === 'game' && (
            <div className="ps-pane">
              <div className="ps-columns">
                <div className="ps-col">
                  <section className="ps-card">
                    <h3 className="ps-card-title">Java</h3>
                    <div className="ps-label">Путь к Java</div>
                    <div className="ps-input-row">
                      <input className="ps-input" value={settings.javaPath || ''} onChange={(e) => updateSetting('javaPath', e.target.value)} placeholder="java" />
                      <button type="button" className="ps-btn" onClick={browseJava}>Обзор…</button>
                    </div>
                    <div className="ps-hint">{javaStatus?.ok ? `Найдена Java ${javaStatus.version || javaStatus.major}` : 'Java не найдена — оставьте пустым для использования PATH или укажите путь к javaw.exe'}</div>
                  </section>
                  <section className="ps-card">
                    <h3 className="ps-card-title">Оперативная память</h3>
                    <div className="ps-mem-head"><span>По умолчанию для новых сборок</span><b>{formatMb(memDraft ?? settings.maxMemoryMb)}</b></div>
                    <input
                      type="range" className="ps-range" min={MEM_FLOOR} max={memCap} step={MEM_STEP}
                      value={Math.min(memDraft ?? settings.maxMemoryMb, memCap)}
                      onChange={(e) => setMemDraft(Number(e.target.value))}
                      onMouseUp={commitMemory} onTouchEnd={commitMemory} onKeyUp={commitMemory}
                    />
                    <div className="ps-hint">Всего на устройстве: {formatMb(totalMem)}. Каждая сборка без собственного значения получает столько памяти.</div>
                  </section>
                  <section className="ps-card">
                    <h3 className="ps-card-title">Сборщик мусора и аргументы</h3>
                    <div className="ps-gc"><GcPicker args={settings.javaArgs} onChange={(v) => updateSetting('javaArgs', v)} compact /></div>
                    <div className="ps-label ps-label-gap">Дополнительные аргументы JVM</div>
                    <input className="ps-input" value={settings.javaArgs || ''} onChange={(e) => updateSetting('javaArgs', e.target.value)} placeholder="-XX:+UseG1GC" />
                    <div className="ps-hint">G1GC — стандартный, ZGC — почти без пауз на больших сборках (Java 15+). Применяются ко всем сборкам.</div>
                  </section>
                </div>
                <div className="ps-col">
                  <section className="ps-card">
                    <h3 className="ps-card-title">Производительность</h3>
                    <label className="ps-toggle-row">
                      <span><b>Экономить ресурсы в фоне</b><i>Когда окно свёрнуто или не в фокусе, анимации и эффекты отключаются.</i></span>
                      <input type="checkbox" className="switch small" checked={settings.pauseInBackground !== false} onChange={(e) => updateSetting('pauseInBackground', e.target.checked)} />
                    </label>
                    <div className="ps-field">
                      <div className="ps-label">Частота анимаций</div>
                      <div className="ps-pills">
                        {[[0, 'Авто'], [60, '60'], [30, '30']].map(([fps, label]) => (
                          <button key={fps} type="button" className={`ps-pill ${(settings.animationFps || 0) === fps ? 'active' : ''}`} onClick={() => updateSetting('animationFps', fps)}>{label}</button>
                        ))}
                      </div>
                      <div className="ps-hint">«Авто» — как у монитора; 30 или 60 кадров/с — легче для ПК.</div>
                    </div>
                  </section>
                </div>
              </div>
            </div>
          )}

          {view === 'visuals' && (
            <div className="ps-pane ps-pane-narrow">
              <section className="ps-card">
                <h3 className="ps-card-title">Визуалы мода Millida</h3>
                <div className="ps-hint">
                  Набор визуалов хранится у каждой сборки отдельно. Визуалы работают через официальный мод Millida: лаунчер сам скачает и установит его в сборку
                  (Fabric, Quilt, Forge или NeoForge), а для Fabric/Quilt — и Fabric API, если его ещё нет; перед следующим запуском в папку сборки попадёт файл
                  <code> config/millida-preset.json</code>; мод прочитает его один раз, применит набор в игре и удалит файл.
                </div>
                {visuals.instances.length === 0 ? (
                  <div className="ps-note">Сборок пока нет — создайте сборку, чтобы выбрать для неё визуалы.</div>
                ) : (
                  <>
                    <div className="ps-label ps-label-gap">Сборка</div>
                    <div className="ps-pills ps-vis-pills">
                      {visuals.instances.map((i) => (
                        <button
                          key={i.id} type="button"
                          className={`ps-pill ${visuals.target?.id === i.id ? 'active' : ''}`}
                          onClick={() => visuals.setTarget(i.id)}
                        >
                          {i.name} · {i.mcVersion}
                        </button>
                      ))}
                    </div>
                    <div className="ps-vis-current">
                      {visuals.chosen ? (
                        <>
                          <img className="ps-vis-rig" src={PRESET_META[visuals.chosen].rig} alt="" draggable={false} />
                          <div>
                            <div className="ps-vis-name">{presetTitle(visuals.chosen)}</div>
                            <div className="ps-hint">
                              {presetCaption(visuals.chosen)}
                              {visuals.pending ? ' · запишется при следующем запуске сборки' : ''}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="ps-hint">Для «{visuals.target?.name}» набор ещё не выбран — мод использует свои обычные визуалы.</div>
                      )}
                    </div>
                    <div className="ps-mod-row">
                      <div className="ps-mod-info">
                        <b>Мод Millida</b>
                        <span>{modStatusLine(millidaMod)}</span>
                      </div>
                      {millidaMod.error ? (
                        <button type="button" className="ps-btn ps-btn-ghost" onClick={() => millidaMod.retry()}>Повторить</button>
                      ) : millidaMod.status?.supported && !millidaMod.status.fresh ? (
                        <button
                          type="button" className="ps-btn ps-btn-primary" disabled={millidaMod.installing}
                          onClick={() => millidaMod.install().catch(() => {})}
                        >
                          {millidaMod.installing ? 'Загрузка…' : modInstallLabel(millidaMod.status)}
                        </button>
                      ) : null}
                    </div>
                    <div className="ps-btn-row">
                      <button type="button" className="ps-btn ps-btn-primary" onClick={visuals.open}>
                        <StarIcon width={15} height={15} /> Открыть визуалы
                      </button>
                      {visuals.chosen && (
                        <button type="button" className="ps-btn ps-btn-ghost" onClick={visuals.reset}>Сбросить выбор</button>
                      )}
                    </div>
                  </>
                )}
              </section>
            </div>
          )}

          {view === 'cloud' && (
            <div className="ps-pane ps-pane-narrow">
              <section className="ps-card">
                <h3 className="ps-card-title">Облачная статистика</h3>
                <div className="ps-hint">Синхронизация по почте: игровые сессии хранятся в облаке и загружаются на другом компьютере. Это не вход в Google-аккаунт — данные привязываются к почте и, если указать, к кодовому слову.</div>
                {googleAcc ? (
                  <>
                    <div className="ps-cloud-card">
                      <div className="ps-cloud-avatar">G</div>
                      <div className="ps-cloud-info">
                        <span>Синхронизация включена</span>
                        <b>{googleAcc.email}</b>
                      </div>
                      <span className="ps-cloud-badge">{googleAcc.protected ? 'С кодовым словом' : 'Без кодового слова'}</span>
                    </div>
                    {!googleAcc.protected && <div className="ps-note">Статистика без кодового слова доступна любому, кто знает вашу почту. Чтобы защитить её, отключите синхронизацию и подключите снова с кодовым словом.</div>}
                    <div className="ps-btn-row">
                      <button type="button" className="ps-btn ps-btn-primary" onClick={runGoogleSync} disabled={googleBusy}><RefreshIcon width={15} height={15} /> {googleBusy ? 'Синхронизация…' : 'Синхронизировать сейчас'}</button>
                      <button type="button" className="ps-btn ps-btn-ghost" onClick={logoutGoogle} disabled={googleBusy}>Отключить синхронизацию</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="ps-label">Почта</div>
                    <input
                      className="ps-input" type="email" value={googleEmail} placeholder="name@example.com"
                      onChange={(e) => setGoogleEmail(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') loginGoogle(); }}
                    />
                    <div className="ps-label ps-label-gap">Кодовое слово <span className="ps-label-now">необязательно</span></div>
                    <input
                      className="ps-input" type="password" autoComplete="new-password" value={googleSecret} placeholder="Кодовое слово"
                      onChange={(e) => setGoogleSecret(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') loginGoogle(); }}
                    />
                    <div className="ps-hint">Кодовое слово меняет адрес облачной копии: без него статистику по одной почте прочитать нельзя. Оно хранится только на устройстве и понадобится на каждом компьютере.</div>
                    <div className="ps-btn-row">
                      <button type="button" className="ps-btn ps-btn-primary" onClick={loginGoogle} disabled={googleBusy || !googleEmail.trim()}>{googleBusy ? 'Подключение…' : 'Подключить'}</button>
                    </div>
                  </>
                )}
                {googleMsg && <div className="ps-hint ps-cloud-msg">{googleMsg}</div>}
                <div className="ps-hint" style={{ marginTop: 10 }}>Что сохраняется: игровые сессии — сборка, время начала и окончания, длительность. Данные привязаны к почте и кодовому слову.</div>
              </section>
            </div>
          )}

          {view === 'about' && (
            <div className="ps-pane ps-pane-narrow">
              <section className="ps-card ps-about-card">
                <div className="ps-about-logo"><img src={logoPng} alt="" draggable={false} /></div>
                <div>
                  <h3 className="ps-card-title">WinModing</h3>
                  <div className="ps-about-ver">Версия {appVersion || '…'} · интерфейс «Игровой»</div>
                  <div className="ps-hint">Лаунчер Minecraft с библиотекой сборок, модами Modrinth и CurseForge, статистикой и облачной синхронизацией.</div>
                </div>
              </section>
              <section className="ps-card">
                <h3 className="ps-card-title">Папка лаунчера</h3>
                <div className="ps-hint">Здесь хранятся сборки, версии игры, библиотеки, скины и статистика.</div>
                <div className="ps-path">{appDir || '…'}</div>
                <div className="ps-btn-row">
                  <button type="button" className="ps-btn" disabled={!appDir} onClick={() => window.api.system.openPath?.(appDir)}>Открыть папку</button>
                </div>
              </section>
            </div>
          )}
        </div>

        <footer className="ps-footer">
          <span>{view === 'hub' ? 'Выберите раздел — откроется только он' : 'Изменения сохраняются сразу'}</span>
          <button type="button" className="ps-back-btn" onClick={() => onNavigate?.('home')}>← На главную</button>
        </footer>
      </div>
    </div>
  );
}
