// Настройки интерфейса «Лаунчер» — третий, полностью самостоятельный стиль:
// окно с заголовком и меню из объёмных кнопок; каждая кнопка открывает только свой
// раздел (без общей панели вкладок), внутри — группы-рамки (fieldset) и ретро-контролы.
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
import {
  UserIcon, PaletteIcon, SettingsIcon, RefreshIcon, InfoIcon, LogOutIcon, CheckIcon, StarIcon,
  ChevronLeft, CloseIcon,
} from '../components/Icons.jsx';
import logoPng from '../assets/logo.png';
import './settings-legacy.css';

const SECTIONS = [
  {
    id: 'interface',
    label: 'Интерфейс и оформление',
    desc: 'Выбор интерфейса, акцент, размер, плотность, анимации, аватар, разделы и клавиши.',
    Icon: PaletteIcon,
  },
  {
    id: 'account',
    label: 'Аккаунт',
    desc: 'Активный аккаунт, управление аккаунтами и активность в Discord.',
    Icon: UserIcon,
  },
  {
    id: 'game',
    label: 'Игра и Java',
    desc: 'Java, оперативная память, сборщик мусора, аргументы JVM и производительность.',
    Icon: SettingsIcon,
  },
  {
    id: 'visuals',
    label: 'Визуалы',
    desc: 'Наборы визуалов мода Millida для сборки: PvP 1.8.9, Кристаллы, Анархии и визуалы.',
    Icon: StarIcon,
  },
  {
    id: 'cloud',
    label: 'Облачная статистика',
    desc: 'Синхронизация игровых сессий по почте и кодовому слову.',
    Icon: RefreshIcon,
  },
  {
    id: 'about',
    label: 'О лаунчере',
    desc: 'Версия WinModing, папка лаунчера и открытие папки.',
    Icon: InfoIcon,
  },
];
const DENSITIES = [['compact', 'Компактный'], ['normal', 'Обычный'], ['roomy', 'Просторный']];
const SECTION_FLAGS = [
  ['showRecent', 'Недавние миры и серверы', 'Блок «Недавние» на главном экране.', true],
  ['showSearchPage', 'Страница «Поиск»', 'Поиск сборок и модов на Modrinth и CurseForge.', true],
  ['showStatsTab', 'Вкладка «Статистика»', 'Время в игре, график по дням и календарь активности.', true],
];
const CARD_FLAGS = [
  ['showPlayButton', 'Кнопка «Играть»', 'Появляется при наведении на карточку сборки.', true],
  ['showInstanceStats', 'Время игры', 'Сколько играли и когда был последний запуск.', true],
  ['showInstanceWeight', 'Вес сборки', 'Размер папки сборки на диске.', false],
];

function LgSwitch({ checked, onChange, label }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label}
      className={`lset-switch ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="lset-switch-track"><span className="lset-switch-knob" /></span>
      <span className="lset-switch-text">{checked ? 'Вкл' : 'Выкл'}</span>
    </button>
  );
}

function ToggleRow({ title, desc, checked, onChange }) {
  return (
    <div className="lset-row">
      <div className="lset-row-text"><b>{title}</b><span>{desc}</span></div>
      <LgSwitch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

export default function LegacySettings(ctx) {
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
  const colorTimer = useRef(null);
  const visuals = useVisualsTarget(instances);
  const millidaMod = useMillidaMod(visuals.target?.id, view === 'visuals');
  useEffect(() => () => clearTimeout(colorTimer.current), []);

  function pickCustomColor(hex) {
    clearTimeout(colorTimer.current);
    colorTimer.current = setTimeout(() => updateSettings({ accentCustom: hex, accentColor: 'custom' }), 120);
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
    if (!await wmConfirm('Сбросить акцент, масштаб, плотность, анимации и фон к значениям по умолчанию? Интерфейс «Лаунчер», аватар и разделы сохранятся.')) return;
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
  const activeSection = SECTIONS.find((s) => s.id === view) || null;

  return (
    <div className="lset-root">
      <div className="lset-window">
        <div className="lset-titlebar">
          <span className="lset-title-icon"><img src={logoPng} alt="" draggable={false} /></span>
          <div className="lset-title-text">
            <b>{activeSection ? activeSection.label : 'Настройки'}</b>
            <span>{activeSection ? 'WinModing · Лаунчер · раздел настроек' : 'WinModing · интерфейс «Лаунчер»'}</span>
          </div>
          {activeSection && (
            <button
              type="button" className="lset-back"
              onClick={() => setView('hub')}
              title="Назад ко всем настройкам" aria-label="Назад ко всем настройкам"
            ><ChevronLeft width={17} height={17} aria-hidden="true" /></button>
          )}
          <button
            type="button" className="lset-title-x"
            onClick={() => onNavigate?.('home')}
            aria-label="Закрыть настройки" title="Закрыть настройки"
          ><CloseIcon width={15} height={15} aria-hidden="true" /></button>
        </div>

        <div className="lset-body">
          {view === 'hub' && (
            <div className="lset-pane">
              <div className="lset-hub-head">
                <h2>Что открыть?</h2>
                <span>Каждая кнопка открывает только свой раздел — как отдельное окно. Назад — стрелкой в заголовке, закрыть — крестиком.</span>
              </div>
              <div className="lset-hub-grid">
                {SECTIONS.map(({ id, label, desc, Icon }) => (
                  <button key={id} type="button" className="lset-hub-btn" onClick={() => setView(id)}>
                    <span className="lset-hub-icon"><Icon width={20} height={20} /></span>
                    <span className="lset-hub-text"><b>{label}</b><span>{desc}</span></span>
                    <span className="lset-hub-arrow" aria-hidden="true">›</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {view === 'interface' && (
            <div className="lset-pane">
              <fieldset className="lset-group">
                <legend className="lset-legend">Интерфейс лаунчера</legend>
                <p className="lset-note">Три самостоятельных стиля. «Лаунчер» — собственный солнечный стиль с тёмным стеклом, зелёными объёмными кнопками и этим окном настроек. Выберите карточку и нажмите «Применить интерфейс» — стиль сменится на выбранный.</p>
                <div className="lset-iface-grid">
                  {INTERFACE_CHOICES.map((o) => (
                    <button
                      key={o.id} type="button" aria-pressed={pendingIface === o.id}
                      className={`lset-iface ${pendingIface === o.id ? 'active' : ''}`}
                      onClick={() => setPendingIface(o.id)}
                    >
                      <div className="lset-iface-preview"><HomePreview id={o.id} /></div>
                      <div className="lset-iface-foot">
                        <span className="lset-iface-name">{o.name}</span>
                        <span className="lset-iface-badge">{o.badge}</span>
                        {iface === o.id && <span className="lset-iface-badge lset-iface-now">сейчас</span>}
                        {pendingIface === o.id && <span className="lset-iface-check"><CheckIcon width={12} height={12} /></span>}
                      </div>
                      <span className="lset-iface-desc">{o.desc}</span>
                    </button>
                  ))}
                </div>
                {pendingIface !== iface && (
                  <div className="lset-apply-bar">
                    <span>
                      Выбран интерфейс «{INTERFACE_CHOICES.find((o) => o.id === pendingIface)?.name}». Нажмите «Применить», чтобы переключить весь лаунчер — настройки откроются уже в его стиле.
                    </span>
                    <button type="button" className="lset-btn lset-btn-primary" onClick={() => updateSettings({ homeLayout: pendingIface, homeLayoutChosen: true })}>
                      Применить интерфейс
                    </button>
                  </div>
                )}
              </fieldset>

              <div className="lset-cols">
                <div className="lset-col">
                  <fieldset className="lset-group">
                    <legend className="lset-legend">Акцент и размер</legend>
                    <div className="lset-label">Акцентный цвет <span className="lset-label-now">{accentName}</span></div>
                    <div className="lset-swatches">
                      {ACCENT_PRESETS.map((p) => (
                        <button
                          key={p.id} type="button" title={p.name} aria-label={p.name} aria-pressed={accent === p.id}
                          className={`lset-swatch ${accent === p.id ? 'active' : ''}`}
                          onClick={() => updateSetting('accentColor', p.id)}
                        ><span style={{ background: `linear-gradient(135deg, ${p.accent}, ${p.accentLight})` }} /></button>
                      ))}
                      <label className={`lset-swatch lset-swatch-custom ${accent === 'custom' ? 'active' : ''}`} title="Свой цвет">
                        <span style={{ background: /^#[0-9a-fA-F]{6}$/.test(settings.accentCustom) ? settings.accentCustom : '#6fc24c' }} />
                        <input
                          type="color" aria-label="Свой цвет"
                          value={/^#[0-9a-fA-F]{6}$/.test(settings.accentCustom) ? settings.accentCustom : '#6fc24c'}
                          onChange={(e) => pickCustomColor(e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="lset-slider-block">
                      <Slider label="Размер интерфейса" value={settings.uiScale ?? 100} min={80} max={130} step={5} unit="%" commitOnRelease onChange={(v) => updateSetting('uiScale', v)} />
                    </div>
                    <div className="lset-row lset-row-col">
                      <div className="lset-row-text"><b>Плотность отступов</b><span>Насколько компактно расположены карточки и списки.</span></div>
                      <div className="lset-pills">
                        {DENSITIES.map(([id, label]) => (
                          <button key={id} type="button" className={`lset-pill ${(settings.density || 'normal') === id ? 'active' : ''}`} onClick={() => updateSetting('density', id)}>{label}</button>
                        ))}
                      </div>
                    </div>
                  </fieldset>

                  <fieldset className="lset-group">
                    <legend className="lset-legend">Движение и анимации</legend>
                    <ToggleRow title="Анимации" desc="Плавные появления окон, меню и кнопок." checked={settings.reduceMotion !== true} onChange={(v) => updateSetting('reduceMotion', !v)} />
                    <ToggleRow title="Экономить ресурсы в фоне" desc="Когда окно свёрнуто или не в фокусе, анимации и эффекты отключаются." checked={settings.pauseInBackground !== false} onChange={(v) => updateSetting('pauseInBackground', v)} />
                  </fieldset>

                  <fieldset className="lset-group">
                    <legend className="lset-legend">Аватар игрока</legend>
                    <div className="lset-pills lset-pills-wide">
                      <button type="button" className={`lset-pill ${(settings.avatarMode || 'skin') !== 'classic' ? 'active' : ''}`} onClick={() => updateSetting('avatarMode', 'skin')}>Скин аккаунта</button>
                      <button type="button" className={`lset-pill ${settings.avatarMode === 'classic' ? 'active' : ''}`} onClick={() => updateSetting('avatarMode', 'classic')}>Стандартный</button>
                    </div>
                    <div className="lset-hint">«Скин аккаунта» показывает настоящую текстуру Minecraft, «Стандартный» — нейтральный классический аватар.</div>
                  </fieldset>
                </div>

                <div className="lset-col">
                  <fieldset className="lset-group">
                    <legend className="lset-legend">Что показывать</legend>
                    {SECTION_FLAGS.map(([key, title, desc]) => (
                      <ToggleRow key={key} title={title} desc={desc} checked={settings[key] !== false} onChange={(v) => updateSetting(key, v)} />
                    ))}
                  </fieldset>

                  <fieldset className="lset-group">
                    <legend className="lset-legend">Карточки сборок</legend>
                    {CARD_FLAGS.map(([key, title, desc, def]) => (
                      <ToggleRow key={key} title={title} desc={desc} checked={def ? settings[key] !== false : !!settings[key]} onChange={(v) => updateSetting(key, v)} />
                    ))}
                  </fieldset>

                  <fieldset className="lset-group">
                    <legend className="lset-legend">Порядок и клавиши</legend>
                    <div className="lset-row">
                      <div className="lset-row-text"><b>Порядок вкладок</b><span>Иконки в меню «Библиотеки» и вкладки внутри сборки можно перетаскивать.</span></div>
                      <button type="button" className="lset-btn" onClick={resetOrder}>Сбросить</button>
                    </div>
                    <div className="lset-row">
                      <div className="lset-row-text"><b>Командная палитра</b><span>Быстрый переход к разделу или сборке. Нажмите на сочетание, чтобы изменить.</span></div>
                      <KeybindRecorder
                        value={settings.keybindings?.commandPalette || DEFAULT_KEYBINDINGS.commandPalette}
                        onChange={(b) => updateSetting('keybindings', { ...settings.keybindings, commandPalette: b })}
                        onReset={() => updateSetting('keybindings', { ...settings.keybindings, commandPalette: DEFAULT_KEYBINDINGS.commandPalette })}
                      />
                    </div>
                  </fieldset>

                  <fieldset className="lset-group lset-group-danger">
                    <legend className="lset-legend">Сброс оформления</legend>
                    <div className="lset-row">
                      <div className="lset-row-text"><b>Вернуть исходный вид</b><span>Акцент, масштаб, плотность, анимации и фон вернутся к значениям по умолчанию. Интерфейс «Лаунчер», аватар и разделы сохранятся.</span></div>
                      <button type="button" className="lset-btn" onClick={resetAppearance}>Сбросить</button>
                    </div>
                  </fieldset>
                </div>
              </div>
            </div>
          )}

          {view === 'account' && (
            <div className="lset-pane lset-pane-narrow">
              <fieldset className="lset-group">
                <legend className="lset-legend">Активный аккаунт</legend>
                {account ? (
                  <div className="lset-account">
                    <div className="lset-face"><AccountFace account={account} size={58} iconSize={26} plain={settings.avatarMode === 'classic'} /></div>
                    <div className="lset-account-text">
                      <b>{account.name}</b>
                      <span>{accountTypeLabel}</span>
                    </div>
                    <div className="lset-account-actions">
                      <button type="button" className="lset-btn" onClick={onOpenAccounts}><UserIcon width={15} height={15} /> Управление аккаунтами</button>
                      <button type="button" className="lset-btn" onClick={handleLogout}><LogOutIcon width={15} height={15} /> Выйти</button>
                    </div>
                  </div>
                ) : (
                  <div className="lset-account lset-account-empty">
                    <div className="lset-account-text">
                      <b>Аккаунт не добавлен</b>
                      <span>Microsoft, ely.by и оффлайн-аккаунты добавляются и переключаются в одном окне.</span>
                    </div>
                    <button type="button" className="lset-btn lset-btn-primary" onClick={onOpenAccounts}><UserIcon width={15} height={15} /> Открыть менеджер аккаунтов</button>
                  </div>
                )}
                <div className="lset-hint">Активный аккаунт используется для запуска игры и ведения статистики.</div>
              </fieldset>
              <fieldset className="lset-group">
                <legend className="lset-legend">Discord</legend>
                <ToggleRow title="Показывать активность в Discord" desc="В профиле Discord будет видно, чем вы заняты: «Ищет моды», «Играет» с названием сборки и аккаунтом." checked={settings.discordPresence !== false} onChange={(v) => updateSetting('discordPresence', v)} />
              </fieldset>
            </div>
          )}

          {view === 'game' && (
            <div className="lset-pane">
              <div className="lset-cols">
                <div className="lset-col">
                  <fieldset className="lset-group">
                    <legend className="lset-legend">Java</legend>
                    <div className="lset-label">Путь к Java <span className="lset-label-now">{javaStatus?.ok ? `Java ${javaStatus.version || javaStatus.major}` : 'не найдена'}</span></div>
                    <div className="lset-input-row">
                      <input className="lset-input" value={settings.javaPath || ''} onChange={(e) => updateSetting('javaPath', e.target.value)} placeholder="java" />
                      <button type="button" className="lset-btn" onClick={browseJava}>Обзор…</button>
                    </div>
                    <div className="lset-hint">{javaStatus?.ok ? `Найдена Java ${javaStatus.version || javaStatus.major}. Путь можно изменить вручную.` : 'Java не найдена — оставьте поле пустым для использования PATH или укажите путь к javaw.exe.'}</div>
                  </fieldset>
                  <fieldset className="lset-group">
                    <legend className="lset-legend">Оперативная память</legend>
                    <div className="lset-mem-head"><span>По умолчанию для новых сборок</span><b>{formatMb(memDraft ?? settings.maxMemoryMb)}</b></div>
                    <input
                      type="range" className="lset-range" min={MEM_FLOOR} max={memCap} step={MEM_STEP}
                      value={Math.min(memDraft ?? settings.maxMemoryMb, memCap)}
                      onChange={(e) => setMemDraft(Number(e.target.value))}
                      onMouseUp={commitMemory} onTouchEnd={commitMemory} onKeyUp={commitMemory}
                    />
                    <div className="lset-hint">Всего на устройстве: {formatMb(totalMem)}. Каждая сборка без собственного значения получает столько памяти.</div>
                  </fieldset>
                </div>
                <div className="lset-col">
                  <fieldset className="lset-group">
                    <legend className="lset-legend">Сборщик мусора и аргументы JVM</legend>
                    <div className="lset-gc"><GcPicker args={settings.javaArgs} onChange={(v) => updateSetting('javaArgs', v)} compact /></div>
                    <div className="lset-label">Дополнительные аргументы JVM</div>
                    <input className="lset-input" value={settings.javaArgs || ''} onChange={(e) => updateSetting('javaArgs', e.target.value)} placeholder="-XX:+UseG1GC" />
                    <div className="lset-hint">G1GC — стандартный, ZGC — почти без пауз на больших сборках (Java 15+). Применяются ко всем сборкам.</div>
                  </fieldset>
                  <fieldset className="lset-group">
                    <legend className="lset-legend">Производительность</legend>
                    <ToggleRow title="Экономить ресурсы в фоне" desc="Когда окно свёрнуто или не в фокусе, анимации и эффекты отключаются." checked={settings.pauseInBackground !== false} onChange={(v) => updateSetting('pauseInBackground', v)} />
                    <div className="lset-row lset-row-col">
                      <div className="lset-row-text"><b>Частота анимаций</b><span>«Авто» — как у монитора; 30 или 60 кадров/с — легче для ПК.</span></div>
                      <div className="lset-pills">
                        {[[0, 'Авто'], [60, '60'], [30, '30']].map(([fps, label]) => (
                          <button key={fps} type="button" className={`lset-pill ${(settings.animationFps || 0) === fps ? 'active' : ''}`} onClick={() => updateSetting('animationFps', fps)}>{label}</button>
                        ))}
                      </div>
                    </div>
                  </fieldset>
                </div>
              </div>
            </div>
          )}

          {view === 'visuals' && (
            <div className="lset-pane lset-pane-narrow">
              <fieldset className="lset-group">
                <legend className="lset-legend">Визуалы мода Millida</legend>
                <div className="lset-hint">
                  Набор визуалов хранится у каждой сборки отдельно. Визуалы работают через официальный мод Millida: лаунчер сам скачает и установит его в сборку
                  (Fabric, Quilt, Forge или NeoForge), а для Fabric/Quilt — и Fabric API, если его ещё нет; перед следующим запуском в папку сборки попадёт файл
                  <code> config/millida-preset.json</code>; мод прочитает его один раз, применит набор в игре и удалит файл.
                </div>
                {visuals.instances.length === 0 ? (
                  <div className="lset-note">Сборок пока нет — создайте сборку, чтобы выбрать для неё визуалы.</div>
                ) : (
                  <>
                    <div className="lset-label lset-label-gap">Сборка</div>
                    <div className="lset-pills lset-pills-wrap">
                      {visuals.instances.map((i) => (
                        <button
                          key={i.id} type="button"
                          className={`lset-pill ${visuals.target?.id === i.id ? 'active' : ''}`}
                          onClick={() => visuals.setTarget(i.id)}
                        >{i.name} · {i.mcVersion}</button>
                      ))}
                    </div>
                    <div className="lset-vis-current">
                      {visuals.chosen ? (
                        <>
                          <img className="lset-vis-rig" src={PRESET_META[visuals.chosen].rig} alt="" draggable={false} />
                          <div>
                            <b>{presetTitle(visuals.chosen)}</b>
                            <span>{presetCaption(visuals.chosen)}{visuals.pending ? ' · запишется при следующем запуске сборки' : ''}</span>
                          </div>
                        </>
                      ) : (
                        <span className="lset-hint">Для «{visuals.target?.name}» набор ещё не выбран — мод использует свои обычные визуалы.</span>
                      )}
                    </div>
                    <div className="lset-row">
                      <div className="lset-row-text"><b>Мод Millida</b><span>{modStatusLine(millidaMod)}</span></div>
                      {millidaMod.error ? (
                        <button type="button" className="lset-btn" onClick={() => millidaMod.retry()}>Повторить</button>
                      ) : millidaMod.status?.supported && !millidaMod.status.fresh ? (
                        <button
                          type="button" className="lset-btn lset-btn-primary" disabled={millidaMod.installing}
                          onClick={() => millidaMod.install().catch(() => {})}
                        >
                          {millidaMod.installing ? 'Загрузка…' : modInstallLabel(millidaMod.status)}
                        </button>
                      ) : null}
                    </div>
                    <div className="lset-btn-row">
                      <button type="button" className="lset-btn lset-btn-primary" onClick={visuals.open}>
                        <StarIcon width={15} height={15} /> Открыть визуалы
                      </button>
                      {visuals.chosen && (
                        <button type="button" className="lset-btn" onClick={visuals.reset}>Сбросить выбор</button>
                      )}
                    </div>
                  </>
                )}
              </fieldset>
            </div>
          )}

          {view === 'cloud' && (
            <div className="lset-pane lset-pane-narrow">
              <fieldset className="lset-group">
                <legend className="lset-legend">Облачная статистика</legend>
                <div className="lset-hint">Синхронизация по почте: игровые сессии хранятся в облаке и загружаются на другом компьютере. Это не вход в Google-аккаунт — данные привязываются к почте и, если указать, к кодовому слову.</div>
                {googleAcc ? (
                  <>
                    <div className="lset-cloud-card">
                      <div className="lset-cloud-avatar">G</div>
                      <div className="lset-cloud-info">
                        <span>Синхронизация включена</span>
                        <b>{googleAcc.email}</b>
                      </div>
                      <span className="lset-cloud-badge">{googleAcc.protected ? 'С кодовым словом' : 'Без кодового слова'}</span>
                    </div>
                    {!googleAcc.protected && <div className="lset-note lset-note-warn">Статистика без кодового слова доступна любому, кто знает вашу почту. Чтобы защитить её, отключите синхронизацию и подключите снова с кодовым словом.</div>}
                    <div className="lset-btn-row">
                      <button type="button" className="lset-btn lset-btn-primary" onClick={runGoogleSync} disabled={googleBusy}><RefreshIcon width={15} height={15} /> {googleBusy ? 'Синхронизация…' : 'Синхронизировать сейчас'}</button>
                      <button type="button" className="lset-btn" onClick={logoutGoogle} disabled={googleBusy}>Отключить синхронизацию</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="lset-label">Почта</div>
                    <input
                      className="lset-input" type="email" value={googleEmail} placeholder="name@example.com"
                      onChange={(e) => setGoogleEmail(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') loginGoogle(); }}
                    />
                    <div className="lset-label lset-label-gap">Кодовое слово <span className="lset-label-now">необязательно</span></div>
                    <input
                      className="lset-input" type="password" autoComplete="new-password" value={googleSecret} placeholder="Кодовое слово"
                      onChange={(e) => setGoogleSecret(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') loginGoogle(); }}
                    />
                    <div className="lset-hint">Кодовое слово меняет адрес облачной копии: без него статистику по одной почте прочитать нельзя. Оно хранится только на устройстве и понадобится на каждом компьютере.</div>
                    <div className="lset-btn-row">
                      <button type="button" className="lset-btn lset-btn-primary" onClick={loginGoogle} disabled={googleBusy || !googleEmail.trim()}>{googleBusy ? 'Подключение…' : 'Подключить'}</button>
                    </div>
                  </>
                )}
                {googleMsg && <div className="lset-note lset-cloud-msg">{googleMsg}</div>}
                <div className="lset-hint">Что сохраняется: игровые сессии — сборка, время начала и окончания, длительность. Данные привязаны к почте и кодовому слову.</div>
              </fieldset>
            </div>
          )}

          {view === 'about' && (
            <div className="lset-pane lset-pane-narrow">
              <fieldset className="lset-group">
                <legend className="lset-legend">О лаунчере</legend>
                <div className="lset-about">
                  <div className="lset-about-logo"><img src={logoPng} alt="" draggable={false} /></div>
                  <div>
                    <b className="lset-about-name">WinModing</b>
                    <div className="lset-about-ver">Версия {appVersion || '…'} · интерфейс «Лаунчер»</div>
                    <div className="lset-hint">Лаунчер Minecraft с библиотекой сборок, модами Modrinth и CurseForge, статистикой и облачной синхронизацией.</div>
                  </div>
                </div>
              </fieldset>
              <fieldset className="lset-group">
                <legend className="lset-legend">Папка лаунчера</legend>
                <div className="lset-hint">Здесь хранятся сборки, версии игры, библиотеки, скины и статистика.</div>
                <div className="lset-path" title={appDir}>{appDir || '…'}</div>
                <div className="lset-btn-row">
                  <button type="button" className="lset-btn" disabled={!appDir} onClick={() => window.api.system.openPath?.(appDir)}>Открыть папку</button>
                </div>
              </fieldset>
            </div>
          )}
        </div>

        <div className="lset-statusbar">
          <span className="lset-status-dot" />
          <span className="lset-status-text">
            {view === 'hub' ? 'Выберите раздел — откроется только он' : 'Изменения сохраняются сразу'}
          </span>
          <button type="button" className="lset-btn lset-btn-primary lset-status-go" onClick={() => onNavigate?.('home')}>← На главную</button>
        </div>
      </div>
    </div>
  );
}
