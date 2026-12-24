import { useEffect, useState } from 'react';
import { LogOutIcon, UserIcon, PaletteIcon, DownloadIcon, SettingsIcon, RefreshIcon } from '../components/Icons.jsx';
import GcPicker from '../components/GcPicker.jsx';
import AccountFace from '../components/AccountFace.jsx';
import FoldersSettings from '../components/FoldersSettings.jsx';
import AppearanceSettings from '../components/AppearanceSettings.jsx';
import { ORDER_RESET_EVENT } from '../utils/useOrder.js';
import { captureBinding, formatBinding, DEFAULT_KEYBINDINGS } from '../utils/keybind.js';
import { MEM_STEP, MEM_FLOOR, memoryCap, formatMb } from '../utils/memory.js';
import './settings-new.css';

const flag = (key, defaultOn) => ({ key, get: (s) => (defaultOn ? s[key] !== false : !!s[key]), set: (checked) => checked });

const STYLE_OPTIONS = [
  { id: 'classic', name: 'Классический', desc: 'Плотные тёмно-зелёные панели.' },
  { id: 'liquid', name: 'Жидкое стекло', desc: 'Прозрачные панели с бликами.' },
];

const INTERFACE_GROUPS = [
  {
    title: 'Разделы',
    items: [
      { ...flag('showRecent', true), label: 'Недавние на главной', desc: 'Недавние миры и серверы над библиотекой.' },
      { ...flag('showBuilderTools', false), label: 'Инструменты строителя', desc: 'Раздел «Схематики» в боковой панели.' },
      { ...flag('showSearchPage', true), label: 'Страница «Поиск»', desc: 'Поиск сборок и модов на Modrinth и CurseForge.' },
      { ...flag('showStatsTab', true), label: 'Вкладка «Статистика»', desc: 'Время в игре и график по дням.' },
    ],
  },
  {
    title: 'Карточки сборок',
    items: [
      { ...flag('showPlayButton', true), label: 'Кнопка «Играть»', desc: 'Появляется при наведении на карточку.' },
      { ...flag('showInstanceStats', true), label: 'Время игры', desc: 'Сколько играли и когда был последний запуск.' },
      { ...flag('showInstanceWeight', false), label: 'Вес сборки', desc: 'Размер папки сборки на диске.' },
    ],
  },
  {
    title: 'Оформление',
    items: [
      { key: 'reduceMotion', get: (s) => !s.reduceMotion, set: (checked) => !checked, label: 'Анимации', desc: 'Плавные появления окон, меню и кнопок.' },
    ],
  },
];

const TABS = [
  { id: 'account', label: 'Аккаунт', Icon: UserIcon },
  { id: 'appearance', label: 'Интерфейс', Icon: PaletteIcon },
  { id: 'game', label: 'Игра и Java', Icon: SettingsIcon },
  { id: 'sync', label: 'Статистика Google', Icon: RefreshIcon },
  { id: 'about', label: 'О лаунчере', Icon: SettingsIcon },
];

export default function Settings({ account, onAccountChange, onSettingsChange, onOpenAccounts }) {
  const [tab, setTab] = useState('account');
  const [settings, setSettings] = useState(null);
  const [javaStatus, setJavaStatus] = useState(null);
  const [appVersion, setAppVersion] = useState('');
  const [totalMem, setTotalMem] = useState(16384);
  const [memDraft, setMemDraft] = useState(null);
  const [googleAcc, setGoogleAcc] = useState(null);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleMsg, setGoogleMsg] = useState(null);

  useEffect(() => {
    window.api.settings.get().then((s) => {
      setSettings(s);
      onSettingsChange?.(s);
    });
    window.api.app.getVersion().then(setAppVersion);
    window.api.system.totalMemoryMb().then(setTotalMem).catch(() => {});
    window.api.stats.getGoogle?.().then((a) => { setGoogleAcc(a || null); if (a?.email) setGoogleEmail(a.email); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (settings) window.api.java.check(settings.javaPath).then(setJavaStatus).catch(() => setJavaStatus(null));
  }, [settings?.javaPath]);

  function updateSetting(key, value) {
    const next = { ...settings, [key]: value };
    setSettings(next);
    onSettingsChange?.(next);
    window.api.settings.set({ [key]: value });
  }

  function updateSettings(partial) {
    const next = { ...settings, ...partial };
    setSettings(next);
    onSettingsChange?.(next);
    window.api.settings.set(partial);
  }

  function resetOrder() {
    window.api.settings.set({ sidebarOrder: [], instanceTabOrder: [] });
    window.dispatchEvent(new Event(ORDER_RESET_EVENT));
  }

  const memCap = memoryCap(totalMem);
  function commitMemory() {
    if (memDraft == null) return;
    const max = memDraft;
    setMemDraft(null);
    const next = { ...settings, maxMemoryMb: max, minMemoryMb: Math.min(1024, max) };
    setSettings(next);
    onSettingsChange?.(next);
    window.api.settings.set({ maxMemoryMb: max, minMemoryMb: Math.min(1024, max) });
  }

  async function handleLogout() {
    await window.api.auth.logout();
    const next = await window.api.auth.getAccount();
    onAccountChange?.(next);
  }

  async function loginGoogle() {
    if (googleBusy) return;
    setGoogleBusy(true);
    setGoogleMsg(null);
    const res = await window.api.stats.googleLogin(googleEmail).catch((e) => ({ ok: false, error: String(e) }));
    setGoogleBusy(false);
    if (!res?.ok) { setGoogleMsg(res?.error || 'Не удалось войти'); return; }
    setGoogleAcc(res.account);
    setGoogleMsg(`Готово: статистика привязана к ${res.account.email}. Сессий: ${res.sessions}.`);
  }

  async function runGoogleSync() {
    if (googleBusy) return;
    setGoogleBusy(true);
    setGoogleMsg(null);
    const res = await window.api.stats.sync().catch((e) => ({ ok: false, error: String(e) }));
    setGoogleBusy(false);
    setGoogleMsg(res?.ok ? `Готово: сессий в облаке — ${res.sessions}` : `Не удалось синхронизировать: ${res?.error || 'ошибка сети'}`);
  }

  async function logoutGoogle() {
    await window.api.stats.googleLogout();
    setGoogleAcc(null);
    setGoogleEmail('');
    setGoogleMsg('Выход из Google выполнен. Статистика осталась на этом компьютере.');
  }

  if (!settings) return <div className="progress-label">Загрузка…</div>;

  const accountTypeLabel = account?.type === 'microsoft' ? 'Microsoft' : account?.type === 'ely' ? 'ely.by' : 'Оффлайн';

  return (
    <div className="settings-new">
      <div className="settings-new-head">
        <h1>Настройки</h1>
        <div className="hint-text">Аккаунт, интерфейс, игра, статистика и сведения о лаунчере.</div>
      </div>

      <div className="settings-shell">
        <nav className="settings-nav">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} className={`settings-nav-btn ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
              <Icon width={17} height={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="settings-panel">
          {tab === 'account' && (
            <section>
              <h2 className="settings-panel-title">Аккаунт</h2>
              <p className="settings-panel-sub">Активный аккаунт используется для запуска игры и ведения статистики.</p>
              {account ? (
                <div className="account-card settings-account-card">
                  <div className="settings-account-face"><AccountFace account={account} size={56} iconSize={24} /></div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="settings-account-name">{account.name}</div>
                    <div className="settings-account-type">{accountTypeLabel}</div>
                  </div>
                  <button className="btn" onClick={onOpenAccounts}><UserIcon width={16} height={16} /> Управление аккаунтами</button>
                  <button className="btn" onClick={handleLogout}><LogOutIcon width={16} height={16} /> Выйти</button>
                </div>
              ) : (
                <div className="settings-empty-card">
                  <p>Аккаунт ещё не добавлен.</p>
                  <button className="btn btn-primary" onClick={onOpenAccounts}><UserIcon width={16} height={16} /> Открыть менеджер аккаунтов</button>
                </div>
              )}
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Все типы аккаунтов</div>
                  <div className="settings-row-desc">Microsoft, ely.by и оффлайн-аккаунты добавляются и переключаются в окне аккаунтов — оно открывается по клику на аватар в боковой панели.</div>
                </div>
                <button className="btn" onClick={onOpenAccounts}>Открыть окно аккаунтов</button>
              </div>
              <h3 className="settings-subtitle">Discord</h3>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Показывать активность в Discord</div>
                  <div className="settings-row-desc">В профиле Discord будет видно, чем вы заняты: «Ищет моды», «Играет» с названием сборки и аккаунтом.</div>
                </div>
                <input type="checkbox" className="switch" checked={settings.discordPresence !== false} onChange={(e) => updateSetting('discordPresence', e.target.checked)} />
              </div>
            </section>
          )}

          {tab === 'appearance' && (
            <section>
              <h2 className="settings-panel-title">Интерфейс</h2>
              <div className="settings-group">
                <div className="settings-group-title">Стиль интерфейса</div>
                <div className="ui-mode-picker">
                  <button type="button" className={`ui-mode-card ${settings.uiMode === 'new' ? 'active' : ''}`} onClick={() => updateSetting('uiMode', 'new')}>
                    <div className="ui-mode-preview new"><span /><span /><span /></div>
                    <div className="ui-mode-name">Графит</div>
                    <div className="ui-mode-desc">Тёмные матовые панели и один акцентный цвет.</div>
                  </button>
                  <button type="button" className={`ui-mode-card ${settings.uiMode !== 'new' ? 'active' : ''}`} onClick={() => updateSetting('uiMode', 'old')}>
                    <div className="ui-mode-preview old"><span /><span /><span /></div>
                    <div className="ui-mode-name">Изумруд</div>
                    <div className="ui-mode-desc">Зелёные полупрозрачные панели с градиентами и бликами.</div>
                  </button>
                </div>
              </div>
              {settings.uiMode !== 'new' && (
                <div className="settings-group">
                  <div className="settings-group-title">Стиль панелей</div>
                  <div className="style-picker">
                    {STYLE_OPTIONS.map((opt) => (
                      <button key={opt.id} type="button" className={`style-card ${(settings.interfaceStyle || 'liquid') === opt.id ? 'active' : ''}`} onClick={() => updateSetting('interfaceStyle', opt.id)}>
                        <div className={`style-card-preview ${opt.id}`}><span className="style-card-preview-bar" /><span className="style-card-preview-chip" /></div>
                        <div className="style-card-name">{opt.name}</div>
                        <div className="style-card-desc">{opt.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="settings-group">
                <div className="settings-group-title">Аватар игрока</div>
                <div className="pill-tabs" style={{ display: 'inline-flex' }}>
                  <button type="button" className={`pill-tab ${(settings.avatarMode || 'classic') !== 'skin' ? 'active' : ''}`} onClick={() => updateSetting('avatarMode', 'classic')}>Стандартный</button>
                  <button type="button" className={`pill-tab ${settings.avatarMode === 'skin' ? 'active' : ''}`} onClick={() => updateSetting('avatarMode', 'skin')}>Скин аккаунта</button>
                </div>
                <div className="ui-toggle-desc" style={{ marginTop: 6 }}>Стандартный — аккуратный классический аватар; «Скин аккаунта» показывает вашу реальную текстуру из Minecraft.</div>
              </div>
              <div className="ui-columns settings-ui-columns">
                <AppearanceSettings settings={settings} updateSetting={updateSetting} updateSettings={updateSettings} />
                {INTERFACE_GROUPS.map((group) => (
                  <div className="ui-group" key={group.title}>
                    <div className="ui-group-title">{group.title}</div>
                    <div className="ui-toggle-grid">
                      {group.items.map((item) => (
                        <label className="ui-toggle" key={item.key}>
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
                <div className="ui-group">
                  <div className="ui-group-title">Порядок вкладок</div>
                  <div className="ui-toggle-desc" style={{ marginBottom: 10 }}>Перетаскивайте иконки в боковой панели и вкладки внутри сборки, чтобы поменять их местами.</div>
                  <button className="btn" onClick={resetOrder}>Сбросить порядок</button>
                </div>
                <div className="ui-group">
                  <div className="ui-group-title">Горячие клавиши</div>
                  <div className="ui-toggle" style={{ cursor: 'default' }}>
                    <div className="ui-toggle-text">
                      <div className="ui-toggle-label">Командная палитра</div>
                      <div className="ui-toggle-desc">Быстрый переход к разделу или сборке.</div>
                    </div>
                    <KeybindRecorder
                      value={settings.keybindings?.commandPalette || DEFAULT_KEYBINDINGS.commandPalette}
                      onChange={(b) => updateSetting('keybindings', { ...settings.keybindings, commandPalette: b })}
                      onReset={() => updateSetting('keybindings', { ...settings.keybindings, commandPalette: DEFAULT_KEYBINDINGS.commandPalette })}
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {tab === 'game' && (
            <section>
              <h2 className="settings-panel-title">Игра и Java</h2>
              <h3 className="settings-subtitle">Java</h3>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Путь к Java</div>
                  <div className="settings-row-desc">{javaStatus?.ok ? `Найдена Java ${javaStatus.version}` : 'Java не найдена — оставьте пустым для использования PATH или укажите путь к javaw.exe'}</div>
                </div>
                <input value={settings.javaPath} onChange={(e) => updateSetting('javaPath', e.target.value)} placeholder="java" />
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Оперативная память по умолчанию</div>
                  <div className="settings-row-desc">Столько памяти получает каждая сборка без своего значения. Всего на устройстве: {formatMb(totalMem)}.</div>
                </div>
                <div style={{ width: 260 }}>
                  <div className="memory-slider-head"><span /><strong>{formatMb(memDraft ?? settings.maxMemoryMb)}</strong></div>
                  <input type="range" className="mem-range" min={MEM_FLOOR} max={memCap} step={MEM_STEP}
                    value={Math.min(memDraft ?? settings.maxMemoryMb, memCap)}
                    onChange={(e) => setMemDraft(Number(e.target.value))}
                    onMouseUp={commitMemory} onTouchEnd={commitMemory} onKeyUp={commitMemory} />
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Сборщик мусора</div>
                  <div className="settings-row-desc">G1GC — стандартный, ZGC — почти без пауз на больших сборках (Java 15+).</div>
                </div>
                <GcPicker args={settings.javaArgs} onChange={(v) => updateSetting('javaArgs', v)} compact />
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Дополнительные аргументы JVM</div>
                  <div className="settings-row-desc">Применяются ко всем сборкам.</div>
                </div>
                <input value={settings.javaArgs} onChange={(e) => updateSetting('javaArgs', e.target.value)} placeholder="-XX:+UseG1GC" />
              </div>
              <h3 className="settings-subtitle">Производительность</h3>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Экономить ресурсы в фоне</div>
                  <div className="settings-row-desc">Когда окно свёрнуто или не в фокусе, анимации и эффекты отключаются.</div>
                </div>
                <input type="checkbox" className="switch" checked={settings.pauseInBackground !== false} onChange={(e) => updateSetting('pauseInBackground', e.target.checked)} />
              </div>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Частота анимаций</div>
                  <div className="settings-row-desc">«Авто» — как у монитора; 30 или 60 кадров/с — легче для ПК.</div>
                </div>
                <div className="gc-picker-row">
                  {[[0, 'Авто'], [60, '60'], [30, '30']].map(([fps, label]) => (
                    <button key={fps} type="button" className={`shot-editor-tool ${(settings.animationFps || 0) === fps ? 'active' : ''}`} onClick={() => updateSetting('animationFps', fps)}>{label}</button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {tab === 'sync' && (
            <section>
              <h2 className="settings-panel-title">Статистика Google</h2>
              <p className="settings-panel-sub">
                Войдите по Google-почте: статистика игровых сессий будет храниться в облаке и загружаться на другом компьютере. Без входа она остаётся только на этом компьютере.
              </p>
              {googleAcc ? (
                <>
                  <div className="settings-google-card">
                    <div className="settings-google-avatar">G</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="settings-google-label">Вы вошли через Google</div>
                      <div className="settings-google-email">{googleAcc.email}</div>
                    </div>
                    <span className="settings-google-badge">Синхронизация включена</span>
                  </div>
                  <div className="settings-google-actions">
                    <button className="btn btn-primary" onClick={runGoogleSync} disabled={googleBusy}>
                      <RefreshIcon width={15} height={15} /> {googleBusy ? 'Синхронизация…' : 'Синхронизировать сейчас'}
                    </button>
                    <button className="btn" onClick={logoutGoogle} disabled={googleBusy}>Выйти из Google</button>
                  </div>
                </>
              ) : (
                <>
                  <div className="settings-google-login">
                    <div className="settings-google-avatar">G</div>
                    <input
                      value={googleEmail}
                      onChange={(e) => setGoogleEmail(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') loginGoogle(); }}
                      placeholder="Ваша Google-почта (name@gmail.com)"
                      type="email"
                    />
                    <button className="btn btn-primary" onClick={loginGoogle} disabled={googleBusy || !googleEmail.trim()}>
                      {googleBusy ? 'Вход…' : 'Войти через Google'}
                    </button>
                  </div>
                  <div className="hint-text" style={{ marginTop: 8 }}>
                    Введите почту — статистика привяжется к ней сразу, без ключей и настройки сервисов.
                  </div>
                </>
              )}
              {googleMsg && <div className="hint-text" style={{ whiteSpace: 'pre-wrap', marginTop: 10 }}>{googleMsg}</div>}
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Что сохраняется</div>
                  <div className="settings-row-desc">Игровые сессии: сборка, время начала и окончания, длительность. Данные привязаны к Google-почте и синхронизируются между устройствами.</div>
                </div>
              </div>
            </section>
          )}

          {tab === 'about' && (
            <section>
              <h2 className="settings-panel-title">О лаунчере</h2>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">WinModing</div>
                  <div className="settings-row-desc">Версия: {appVersion || '…'}</div>
                </div>
              </div>
              <h3 className="settings-subtitle">Библиотека</h3>
              <FoldersSettings />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function KeybindRecorder({ value, onChange, onReset }) {
  const [recording, setRecording] = useState(false);
  useEffect(() => {
    if (!recording) return undefined;
    function onKeyDown(e) {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') { setRecording(false); return; }
      const next = captureBinding(e);
      if (next) { onChange(next); setRecording(false); }
    }
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [recording, onChange]);
  return (
    <div className="keybind-recorder">
      <button type="button" className={`keybind-value ${recording ? 'recording' : ''}`} onClick={() => setRecording(true)}>
        {recording ? 'Нажмите клавиши…' : formatBinding(value)}
      </button>
      <button className="btn-text" onClick={() => { setRecording(false); onReset(); }}>Сбросить</button>
    </div>
  );
}
