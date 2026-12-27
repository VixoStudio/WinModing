import { useEffect, useState } from 'react';
import { LogOutIcon, UserIcon, PaletteIcon, SettingsIcon, RefreshIcon, StarIcon, InfoIcon } from '../components/Icons.jsx';
import GcPicker from '../components/GcPicker.jsx';
import AccountFace from '../components/AccountFace.jsx';
import InterfaceTab from '../components/InterfaceTab.jsx';
import PlaySettings from './PlaySettings.jsx';
import LegacySettings from './LegacySettings.jsx';
import { MEM_STEP, MEM_FLOOR, memoryCap, formatMb } from '../utils/memory.js';
import { interfaceOf } from '../utils/theme.js';
import { modInstallLabel, modStatusLine, presetCaption, presetTitle, useMillidaMod, useVisualsTarget } from '../utils/visualsPreset.js';
import './settings-new.css';

const TABS = [
  { id: 'account', label: 'Аккаунт', Icon: UserIcon },
  { id: 'appearance', label: 'Интерфейс', Icon: PaletteIcon },
  { id: 'game', label: 'Игра и Java', Icon: SettingsIcon },
  { id: 'visuals', label: 'Визуалы', Icon: StarIcon },
  { id: 'sync', label: 'Облачная статистика', Icon: RefreshIcon },
  { id: 'about', label: 'О лаунчере', Icon: InfoIcon },
];

export default function Settings({ account, instances = [], onAccountChange, onSettingsChange, onOpenAccounts, onNavigate }) {
  const [tab, setTab] = useState('account');
  const [settings, setSettings] = useState(null);
  const [javaStatus, setJavaStatus] = useState(null);
  const [appVersion, setAppVersion] = useState('');
  const [totalMem, setTotalMem] = useState(16384);
  const [memDraft, setMemDraft] = useState(null);
  const [googleAcc, setGoogleAcc] = useState(null);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleSecret, setGoogleSecret] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleMsg, setGoogleMsg] = useState(null);
  const [appDir, setAppDir] = useState('');
  const visuals = useVisualsTarget(instances);
  const iface = interfaceOf(settings);
  // Статус мода запрашиваем только когда открыт раздел «Визуалы» (иначе лишний запрос к CDN).
  const millidaMod = useMillidaMod(visuals.target?.id, iface === 'library' && tab === 'visuals');

  useEffect(() => {
    window.api.settings.get().then((s) => {
      setSettings(s);
      onSettingsChange?.(s);
    });
    window.api.app.getVersion().then(setAppVersion);
    window.api.system.totalMemoryMb().then(setTotalMem).catch(() => {});
    window.api.system.appDirectory?.().then((dir) => setAppDir(String(dir || ''))).catch(() => {});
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

  async function browseJava() {
    const res = await window.api.java.browse?.().catch(() => null);
    if (res?.ok && res.path) updateSetting('javaPath', res.path);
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
    const res = await window.api.stats.googleLogin(googleEmail, googleSecret).catch((e) => ({ ok: false, error: String(e) }));
    setGoogleBusy(false);
    if (!res?.ok) { setGoogleMsg(res?.error || 'Не удалось подключить синхронизацию'); return; }
    setGoogleAcc(res.account);
    setGoogleSecret('');
    setGoogleMsg(`Готово: статистика привязана к ${res.account.email}${res.account.protected ? ' (с кодовым словом)' : ' (без кодового слова)'}. Сессий: ${res.sessions}.`);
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
    setGoogleSecret('');
    setGoogleMsg('Синхронизация отключена. Статистика осталась на этом компьютере.');
  }

  if (!settings) return <div className="progress-label">Загрузка…</div>;

  const accountTypeLabel = account?.type === 'microsoft' ? 'Microsoft' : account?.type === 'ely' ? 'ely.by' : 'Оффлайн';

  // У каждого интерфейса свои настройки: «Библиотека» — вертикальное меню и панель,
  // «Игровой» — второй стиль (горизонтальные вкладки-пилюли и дашборд),
  // «Лаунчер» — третий стиль (окно с панелью инструментов и группами-рамками).
  // Общие данные и обработчики живут здесь, разметка у каждого интерфейса своя.
  if (iface !== 'library') {
    const ctx = {
      account, accountTypeLabel, settings, updateSetting, updateSettings, onOpenAccounts, onNavigate, handleLogout,
      javaStatus, totalMem, memCap, memDraft, setMemDraft, commitMemory,
      googleAcc, googleEmail, setGoogleEmail, googleSecret, setGoogleSecret, googleBusy, googleMsg,
      loginGoogle, runGoogleSync, logoutGoogle, appVersion, appDir, instances,
    };
    return iface === 'play' ? <PlaySettings {...ctx} /> : <LegacySettings {...ctx} />;
  }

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
                  <div className="settings-account-face"><AccountFace account={account} size={56} iconSize={24} plain={settings.avatarMode === 'classic'} /></div>
                  <div style={{ flex: '1 1 150px', minWidth: 0 }}>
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
              <div className="hint-text" style={{ margin: '10px 0 4px' }}>
                Microsoft, ely.by и оффлайн-аккаунты добавляются и переключаются в одном окне — «Управление аккаунтами».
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
            <InterfaceTab settings={settings} updateSetting={updateSetting} updateSettings={updateSettings} />
          )}

          {tab === 'game' && (
            <section>
              <h2 className="settings-panel-title">Игра и Java</h2>
              <h3 className="settings-subtitle">Java</h3>
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Путь к Java</div>
                  <div className="settings-row-desc">{javaStatus?.ok ? `Найдена Java ${javaStatus.version || javaStatus.major}` : 'Java не найдена — оставьте пустым для использования PATH или укажите путь к javaw.exe'}</div>
                </div>
                <div className="settings-java-row">
                  <input value={settings.javaPath || ''} onChange={(e) => updateSetting('javaPath', e.target.value)} placeholder="java" />
                  <button type="button" className="btn" onClick={browseJava}>Обзор…</button>
                </div>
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

          {tab === 'visuals' && (
            <section>
              <h2 className="settings-panel-title">Визуалы</h2>
              <p className="settings-panel-sub">
                Наборы визуалов мода Millida: «PvP 1.8.9», «Кристаллы» и «Анархии и визуалы». Выбор хранится у каждой сборки отдельно.
                Визуалы работают через официальный мод Millida — лаунчер сам скачает и установит его в выбранную сборку (Fabric, Quilt, Forge или NeoForge),
                а для Fabric/Quilt — и Fabric API, если его ещё нет; перед следующим запуском в папку сборки попадёт файл <code>config/millida-preset.json</code>: мод прочитает его один раз, применит набор в игре и удалит файл.
              </p>
              {instances.length === 0 ? (
                <div className="settings-empty-card">
                  <p>Сборок пока нет — создайте сборку, чтобы выбрать для неё визуалы.</p>
                </div>
              ) : (
                <>
                  <div className="settings-row">
                    <div>
                      <div className="settings-row-label">Сборка</div>
                      <div className="settings-row-desc">Для какой сборки выбрать набор визуалов.</div>
                    </div>
                    <select value={visuals.target?.id || ''} onChange={(e) => visuals.setTarget(e.target.value)}>
                      {instances.map((i) => (
                        <option key={i.id} value={i.id}>{i.name} · {i.mcVersion}</option>
                      ))}
                    </select>
                  </div>
                  <div className="settings-row">
                    <div>
                      <div className="settings-row-label">Текущий набор</div>
                      <div className="settings-row-desc">
                        {visuals.chosen
                          ? `${presetTitle(visuals.chosen)} — ${presetCaption(visuals.chosen)}.${visuals.pending ? ' Запишется при следующем запуске сборки.' : ''}`
                          : 'Не выбран — мод использует свои обычные визуалы.'}
                      </div>
                    </div>
                    <div className="gc-picker-row">
                      <button type="button" className="btn btn-primary" onClick={visuals.open}>Открыть визуалы</button>
                      {visuals.chosen && <button type="button" className="btn" onClick={visuals.reset}>Сбросить</button>}
                    </div>
                  </div>
                  <div className="settings-row">
                    <div>
                      <div className="settings-row-label">Мод Millida</div>
                      <div className="settings-row-desc">{modStatusLine(millidaMod)}</div>
                    </div>
                    {millidaMod.error ? (
                      <button type="button" className="btn" onClick={() => millidaMod.retry()}>Повторить</button>
                    ) : millidaMod.status?.supported && !millidaMod.status.fresh ? (
                      <button
                        type="button" className="btn btn-primary" disabled={millidaMod.installing}
                        onClick={() => millidaMod.install().catch(() => {})}
                      >
                        {millidaMod.installing ? 'Загрузка…' : modInstallLabel(millidaMod.status)}
                      </button>
                    ) : null}
                  </div>
                  <div className="hint-text" style={{ marginTop: 8 }}>
                    В окне визуалов — три набора с картинками. Мод Millida устанавливается автоматически при первом выборе набора; для Vanilla-сборок визуалы недоступны.
                  </div>
                </>
              )}
            </section>
          )}

          {tab === 'sync' && (
            <section>
              <h2 className="settings-panel-title">Облачная статистика</h2>
              <p className="settings-panel-sub">
                Синхронизация по почте: игровые сессии хранятся в облаке и загружаются на другом компьютере. Это не вход в Google-аккаунт — данные привязываются к почте и, если указать, к кодовому слову. Без синхронизации статистика остаётся только на этом компьютере.
              </p>
              {googleAcc ? (
                <>
                  <div className="settings-google-card">
                    <div className="settings-google-avatar">G</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="settings-google-label">Синхронизация включена</div>
                      <div className="settings-google-email">{googleAcc.email}</div>
                    </div>
                    <span className="settings-google-badge">{googleAcc.protected ? 'С кодовым словом' : 'Без кодового слова'}</span>
                  </div>
                  {!googleAcc.protected && (
                    <div className="hint-text" style={{ marginBottom: 8 }}>
                      Статистика без кодового слова доступна любому, кто знает вашу почту. Чтобы защитить её, отключите синхронизацию и подключите снова с кодовым словом.
                    </div>
                  )}
                  <div className="settings-google-actions">
                    <button className="btn btn-primary" onClick={runGoogleSync} disabled={googleBusy}>
                      <RefreshIcon width={15} height={15} /> {googleBusy ? 'Синхронизация…' : 'Синхронизировать сейчас'}
                    </button>
                    <button className="btn" onClick={logoutGoogle} disabled={googleBusy}>Отключить синхронизацию</button>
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
                      placeholder="Почта (name@example.com)"
                      type="email"
                    />
                    <input
                      value={googleSecret}
                      onChange={(e) => setGoogleSecret(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') loginGoogle(); }}
                      placeholder="Кодовое слово (необязательно)"
                      type="password"
                      autoComplete="new-password"
                    />
                    <button className="btn btn-primary" onClick={loginGoogle} disabled={googleBusy || !googleEmail.trim()}>
                      {googleBusy ? 'Подключение…' : 'Подключить'}
                    </button>
                  </div>
                  <div className="hint-text" style={{ marginTop: 8 }}>
                    Кодовое слово меняет адрес облачной копии: без него статистику по одной почте прочитать нельзя. Оно хранится только на устройстве и понадобится на каждом компьютере.
                  </div>
                </>
              )}
              {googleMsg && <div className="hint-text" style={{ whiteSpace: 'pre-wrap', marginTop: 10 }}>{googleMsg}</div>}
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Что сохраняется</div>
                  <div className="settings-row-desc">Игровые сессии: сборка, время начала и окончания, длительность. Данные привязаны к почте и кодовому слову и синхронизируются между устройствами.</div>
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
              <div className="settings-row">
                <div>
                  <div className="settings-row-label">Папка лаунчера</div>
                  <div className="settings-row-desc">Здесь хранятся сборки, версии игры, библиотеки, скины и статистика.</div>
                  <div className="folder-path" title={appDir}>{appDir || '…'}</div>
                </div>
                <button type="button" className="btn" disabled={!appDir} onClick={() => window.api.system.openPath?.(appDir)}>
                  Открыть папку
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

