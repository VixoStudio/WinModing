import { useEffect, useState } from 'react';
import {
  GlobeIcon, UserIcon, RefreshIcon, ExternalLinkIcon, LogOutIcon, DownloadIcon, CheckIcon, ModrinthIcon,
} from '../components/Icons.jsx';
import './modrinth-page.css';

const TOKEN_KEY = 'winmoding.modrinthToken';
const RECENT_KEY = 'winmoding.modrinthRecent';
const LAUNCHER_PORT = 38472;
const readRecent = () => {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
};
const formatDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
};
const formatCount = (n) => {
  const v = Number(n || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.0', '')} млн`;
  if (v >= 10_000) return `${Math.round(v / 1000)} тыс.`;
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace('.0', '')} тыс.`;
  return String(v);
};
const openExternal = (url) => window.api.shell.openExternal(url);

function ProjectList({ projects, loading, error }) {
  if (loading) return <div className="mr-muted">Загрузка проектов…</div>;
  if (error) return <div className="mr-error">{error}</div>;
  if (!projects?.length) return <div className="mr-muted">Опубликованных проектов пока нет.</div>;
  return (
    <div className="mr-projects">
      {projects.slice(0, 8).map((p) => (
        <button key={p.id || p.slug} type="button" className="mr-project" onClick={() => openExternal(`https://modrinth.com/${p.project_type || 'project'}/${p.slug || p.id}`)} title="Открыть на Modrinth">
          {p.icon_url
            ? <img src={p.icon_url} alt="" loading="lazy" />
            : <span className="mr-project-fallback"><GlobeIcon width={18} height={18} /></span>}
          <span className="mr-project-main">
            <span className="mr-project-title">{p.title}</span>
            <span className="mr-project-meta">
              {formatCount(p.downloads)} загрузок · {formatCount(p.followers)} подписчиков
            </span>
          </span>
        </button>
      ))}
      {projects.length > 8 && <div className="mr-muted">И ещё {projects.length - 8} проектов на Modrinth.</div>}
    </div>
  );
}

function UserCard({ user, projects, projectsLoading, projectsError, badge, onProjects }) {
  if (!user) return null;
  const role = user.role === 'admin' ? 'Администратор Modrinth' : user.role === 'moderator' ? 'Модератор Modrinth' : 'Участник Modrinth';
  return (
    <div className="mr-user">
      <div className="mr-user-head">
        {user.avatar_url
          ? <img className="mr-avatar" src={user.avatar_url} alt="" />
          : <span className="mr-avatar mr-avatar-fallback"><UserIcon width={22} height={22} /></span>}
        <div className="mr-user-info">
          <div className="mr-user-name">
            {user.name || user.username}
            <span className="mr-username">@{user.username}</span>
            {badge && <span className="mr-badge">{badge}</span>}
          </div>
          <div className="mr-user-sub">
            {role}{user.created ? ` · с ${formatDate(user.created)}` : ''}
          </div>
          {user.bio && <div className="mr-bio">{user.bio}</div>}
        </div>
        <button type="button" className="btn" onClick={() => openExternal(`https://modrinth.com/user/${encodeURIComponent(user.username)}`)}>
          <ExternalLinkIcon width={14} height={14} /> Профиль
        </button>
      </div>
      <div className="mr-user-projects-head">
        <span>Проекты</span>
        {onProjects && (
          <button type="button" className="btn-text" onClick={onProjects}>
            <RefreshIcon width={13} height={13} /> Обновить
          </button>
        )}
      </div>
      <ProjectList projects={projects} loading={projectsLoading} error={projectsError} />
    </div>
  );
}

export default function Modrinth({ instances = [] }) {
  const [token, setToken] = useState(() => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } });
  const [tokenDraft, setTokenDraft] = useState('');
  const [me, setMe] = useState(null);
  const [meBusy, setMeBusy] = useState(false);
  const [meError, setMeError] = useState(null);
  const [launchBusy, setLaunchBusy] = useState(false);
  const [launchError, setLaunchError] = useState(null);
  const [meProjects, setMeProjects] = useState([]);
  const [meProjectsLoading, setMeProjectsLoading] = useState(false);

  const [query, setQuery] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState(null);
  const [lookedUser, setLookedUser] = useState(null);
  const [lookedProjects, setLookedProjects] = useState([]);
  const [lookedProjectsLoading, setLookedProjectsLoading] = useState(false);
  const [lookedProjectsError, setLookedProjectsError] = useState(null);
  const [recent, setRecent] = useState(readRecent);
  const [authors, setAuthors] = useState([]);

  const [shareId, setShareId] = useState(() => instances[0]?.id || '');
  const [shareBusy, setShareBusy] = useState(false);
  const [shareMsg, setShareMsg] = useState(null);

  useEffect(() => {
    if (!shareId && instances[0]?.id) setShareId(instances[0].id);
  }, [instances, shareId]);

  async function loadProjectsFor(user, setProjects, setLoading, setError) {
    if (!user?.id && !user?.username) return;
    setLoading(true); setError(null);
    const res = await window.api.modrinth.userProjects(user.id || user.username).catch((e) => ({ ok: false, error: String(e) }));
    setLoading(false);
    if (res?.ok) setProjects(res.projects || []);
    else { setProjects([]); setError(res?.error || 'Не удалось загрузить проекты'); }
  }

  async function loadMe(useToken = token) {
    if (!useToken) { setMe(null); return; }
    setMeBusy(true); setMeError(null);
    const res = await window.api.modrinth.account(useToken).catch((e) => ({ ok: false, error: String(e) }));
    setMeBusy(false);
    if (!res?.ok) {
      setMe(null);
      setMeError(res?.status === 401 ? 'Сессия Modrinth истекла — войдите заново.' : (res?.error || 'Не удалось войти в Modrinth'));
      return;
    }
    if (res.token && res.token !== useToken) {
      try { localStorage.setItem(TOKEN_KEY, res.token); } catch { /* ignore */ }
      setToken(res.token);
    }
    setMe(res.user);
    setMeProjects([]);
    loadProjectsFor(res.user, setMeProjects, setMeProjectsLoading, () => {});
  }

  useEffect(() => {
    if (token) loadMe(token);
    window.api.modrinth.popularAuthors?.().then((res) => { if (res?.ok) setAuthors(res.authors || []); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loginPat(e) {
    e?.preventDefault?.();
    const value = tokenDraft.trim();
    if (!value || meBusy) return;
    setMeBusy(true); setMeError(null);
    const res = await window.api.modrinth.account(value).catch((err) => ({ ok: false, error: String(err) }));
    setMeBusy(false);
    if (!res?.ok) {
      setMeError(res?.status === 401 ? 'Токен не подошёл. Создайте Personal Access Token в настройках Modrinth и скопируйте его целиком.' : (res?.error || 'Не удалось войти в Modrinth'));
      return;
    }
    try { localStorage.setItem(TOKEN_KEY, value); } catch { /* private mode */ }
    setToken(value);
    setTokenDraft('');
    setMe(res.user);
    setMeProjects([]);
    loadProjectsFor(res.user, setMeProjects, setMeProjectsLoading, () => {});
  }

  async function loginOfficial(e) {
    e?.preventDefault?.();
    if (launchBusy) return;
    setLaunchBusy(true); setLaunchError(null);
    const res = await window.api.modrinth.launcherLogin({ port: LAUNCHER_PORT }).catch((err) => ({ ok: false, error: String(err) }));
    setLaunchBusy(false);
    if (!res?.ok) {
      setLaunchError(res?.error || 'Не удалось войти через Modrinth');
      return;
    }
    try { localStorage.setItem(TOKEN_KEY, res.token); } catch { /* private mode */ }
    setToken(res.token);
    setMe(res.user);
    setMeProjects([]);
    loadProjectsFor(res.user, setMeProjects, setMeProjectsLoading, () => {});
  }

  function logout() {
    try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
    setToken(''); setMe(null); setMeError(null); setMeProjects([]);
  }

  async function lookup(rawName = query) {
    const name = String(rawName || '').trim().replace(/^@/, '');
    if (!name || lookupBusy) return;
    setLookupBusy(true); setLookupError(null);
    setLookedUser(null); setLookedProjects([]); setLookedProjectsError(null);
    const res = await window.api.modrinth.userByName(name).catch((e) => ({ ok: false, error: String(e) }));
    setLookupBusy(false);
    if (!res?.ok) { setLookupError(res?.error || 'Пользователь не найден'); return; }
    setLookedUser(res.user);
    loadProjectsFor(res.user, setLookedProjects, setLookedProjectsLoading, setLookedProjectsError);
    const uname = res.user.username;
    const next = [uname, ...recent.filter((x) => x.toLowerCase() !== uname.toLowerCase())].slice(0, 8);
    setRecent(next);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }

  async function shareBuild() {
    if (!shareId || shareBusy) return;
    setShareBusy(true); setShareMsg(null);
    const res = await window.api.instances.export(shareId).catch((e) => ({ ok: false, error: String(e) }));
    setShareBusy(false);
    if (res?.ok) setShareMsg({ ok: true, text: `Сборка сохранена: ${res.path}\nОтправьте этот .mrpack другу — в WinModing его можно установить через «Создать сборку» → импорт .mrpack.` });
    else if (!res?.canceled) setShareMsg({ ok: false, text: res?.error || 'Не удалось экспортировать сборку' });
  }

  return (
    <div className="mr-page">
      <div className="page-header">
        <div>
          <h1>Modrinth</h1>
          <div className="hint-text">Аккаунт Modrinth, другие пользователи и обмен сборками.</div>
        </div>
      </div>

      <div className="mr-grid">
        <section className="mr-card mr-account">
          <div className="mr-card-head">
            <span className="mr-card-title"><ModrinthIcon width={17} height={17} /> Мой аккаунт Modrinth</span>
            {me && <span className="mr-badge mr-badge-ok"><CheckIcon width={12} height={12} /> Вход выполнен</span>}
          </div>
          {me ? (
            <>
              <UserCard user={me} projects={meProjects} projectsLoading={meProjectsLoading} projectsError={null} badge="Это вы" onProjects={() => loadProjectsFor(me, setMeProjects, setMeProjectsLoading, () => {})} />
              <div className="mr-actions">
                <button type="button" className="btn" onClick={logout}><LogOutIcon width={14} height={14} /> Выйти из Modrinth</button>
              </div>
            </>
          ) : (
            <>
              <form className="mr-login" onSubmit={loginOfficial}>
                <p className="mr-text">
                  Нажмите кнопку — откроется сайт <strong>modrinth.com</strong>, войдите в свой аккаунт, и лаунчер подключится автоматически.
                </p>
                <button type="submit" className="btn btn-primary mr-login-main" disabled={launchBusy}>
                  {launchBusy ? 'Ожидание входа в браузере…' : 'Войти через Modrinth'}
                </button>
                <div className="mr-hint">
                  Это официальный вход Modrinth для лаунчеров: после входа вкладка сама вернёт вас в WinModing.
                </div>
                {launchError && <div className="mr-error">{launchError}</div>}
              </form>
              <details className="mr-pat">
                <summary>Другой способ: Personal Access Token</summary>
                <form className="mr-login" onSubmit={loginPat}>
                  <div className="mr-login-row">
                    <input
                      type="password"
                      value={tokenDraft}
                      onChange={(e) => setTokenDraft(e.target.value)}
                      placeholder="mrp_…"
                      autoComplete="off"
                      aria-label="Personal Access Token Modrinth"
                    />
                    <button type="submit" className="btn" disabled={meBusy || !tokenDraft.trim()}>
                      {meBusy ? 'Проверка…' : 'Войти'}
                    </button>
                  </div>
                  <div className="mr-hint">
                    Где взять: <button type="button" className="mr-link" onClick={() => openExternal('https://modrinth.com/settings/pats')}>modrinth.com/settings/pats</button>.
                  </div>
                  {meError && <div className="mr-error">{meError}</div>}
                </form>
              </details>
            </>
          )}
        </section>

        <section className="mr-card mr-share">
          <div className="mr-card-head">
            <span className="mr-card-title"><DownloadIcon width={17} height={17} /> Поделиться сборкой</span>
          </div>
          <p className="mr-text">
            Экспортируйте сборку в <strong>.mrpack</strong> и отправьте файл другу — он установит её в WinModing или в Modrinth App.
          </p>
          {instances.length === 0 ? (
            <div className="mr-muted">Сборок пока нет — создайте первую в библиотеке.</div>
          ) : (
            <div className="mr-share-row">
              <select value={shareId} onChange={(e) => setShareId(e.target.value)} aria-label="Сборка для экспорта">
                {instances.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
              <button type="button" className="btn btn-primary" onClick={shareBuild} disabled={shareBusy || !shareId}>
                {shareBusy ? 'Экспорт…' : 'Экспортировать .mrpack'}
              </button>
            </div>
          )}
          {shareMsg && <div className={shareMsg.ok ? 'mr-success' : 'mr-error'} style={{ whiteSpace: 'pre-wrap' }}>{shareMsg.text}</div>}
          <div className="mr-hint">
            У Modrinth нет API друзей и личных сообщений, поэтому передача сборок работает через файл .mrpack.
          </div>
        </section>

        <section className="mr-card mr-search">
          <div className="mr-card-head">
            <span className="mr-card-title"><UserIcon width={17} height={17} /> Найти пользователя Modrinth</span>
          </div>
          <form className="mr-login-row" onSubmit={(e) => { e.preventDefault(); lookup(); }}>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ник на Modrinth, например jellysquid3" aria-label="Ник пользователя Modrinth" />
            <button type="submit" className="btn btn-primary" disabled={lookupBusy || !query.trim()}>
              {lookupBusy ? 'Поиск…' : 'Найти'}
            </button>
          </form>
          {lookupError && <div className="mr-error">{lookupError}</div>}
          {lookedUser && (
            <UserCard
              user={lookedUser}
              projects={lookedProjects}
              projectsLoading={lookedProjectsLoading}
              projectsError={lookedProjectsError}
              onProjects={() => loadProjectsFor(lookedUser, setLookedProjects, setLookedProjectsLoading, setLookedProjectsError)}
            />
          )}
          {recent.length > 0 && (
            <div className="mr-chips-block">
              <div className="mr-subtitle">Вы недавно смотрели</div>
              <div className="mr-chips">
                {recent.map((name) => (
                  <button key={name} type="button" className="mr-chip" onClick={() => { setQuery(name); lookup(name); }}>@{name}</button>
                ))}
              </div>
            </div>
          )}
          {authors.length > 0 && (
            <div className="mr-chips-block">
              <div className="mr-subtitle">Популярные авторы Modrinth</div>
              <div className="mr-chips">
                {authors.map((name) => (
                  <button key={name} type="button" className="mr-chip" onClick={() => { setQuery(name); lookup(name); }}>{name}</button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
