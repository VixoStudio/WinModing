import { useEffect, useState } from 'react';
import {
  GlobeIcon, UserIcon, RefreshIcon, ExternalLinkIcon, LogOutIcon, DownloadIcon, CheckIcon, ModrinthIcon,
  HeartIcon, CalendarIcon,
} from '../components/Icons.jsx';
import Select from '../components/Select.jsx';
import { formatRelativeDate } from '../api/modrinth.js';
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
const pluralRu = (n, one, few, many) => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
};
const PROJECT_TYPES = { mod: 'Мод', modpack: 'Сборка', resourcepack: 'Ресурспак', shader: 'Шейдер', plugin: 'Плагин', datapack: 'Датапак', project: 'Проект' };
const projectTypeLabel = (type) => PROJECT_TYPES[String(type || '').toLowerCase()] || 'Проект';
const projectTypeId = (type) => (PROJECT_TYPES[String(type || '').toLowerCase()] ? String(type).toLowerCase() : 'project');
const totalOf = (projects, key) => (projects || []).reduce((sum, p) => sum + Number(p?.[key] || 0), 0);
const openExternal = (url) => window.api.shell.openExternal(url);

function ProjectList({ projects, loading, error }) {
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { setShowAll(false); }, [projects]);
  if (loading) {
    return (
      <div className="mr-projects" aria-label="Загрузка проектов">
        {[0, 1, 2].map((i) => (
          <div className="mr-project-skeleton" key={i}>
            <span className="mr-sk-icon" />
            <span className="mr-sk-body">
              <span className="mr-sk-line" />
              <span className="mr-sk-line short" />
            </span>
          </div>
        ))}
      </div>
    );
  }
  if (error) return <div className="mr-error">{error}</div>;
  if (!projects?.length) return <div className="mr-empty">Опубликованных проектов пока нет.</div>;
  const visible = showAll ? projects : projects.slice(0, 8);
  return (
    <>
      <div className="mr-projects">
        {visible.map((p) => {
          const slug = p.slug || p.id;
          const typeKey = projectTypeId(p.project_type);
          const href = `https://modrinth.com/${typeKey}/${encodeURIComponent(slug)}`;
          const summary = p.description || p.summary || '';
          return (
            <button key={p.id || p.slug} type="button" className="mr-project" onClick={() => openExternal(href)} title={`Открыть «${p.title || slug}» на Modrinth`}>
              {p.icon_url
                ? <img src={p.icon_url} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                : <span className="mr-project-fallback"><GlobeIcon width={20} height={20} /></span>}
              <span className="mr-project-main">
                <span className="mr-project-top">
                  <span className="mr-project-title">{p.title || p.name || slug}</span>
                  <span className={`mr-type-chip ${typeKey}`}>{projectTypeLabel(p.project_type)}</span>
                </span>
                {summary && <span className="mr-project-desc">{summary}</span>}
                <span className="mr-project-meta">
                  <span title="Загрузки"><DownloadIcon width={12} height={12} /> {formatCount(p.downloads)}</span>
                  <span title="Подписчики"><HeartIcon width={12} height={12} /> {formatCount(p.followers)}</span>
                  {p.updated && <span title="Обновлён"><CalendarIcon width={12} height={12} /> {formatRelativeDate(p.updated)}</span>}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {projects.length > 8 && (
        <button type="button" className="btn-text mr-show-all" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Свернуть список' : `Показать все (${projects.length})`}
        </button>
      )}
    </>
  );
}

function UserCard({ user, projects, projectsLoading, projectsError, badge, onProjects }) {
  if (!user) return null;
  const role = user.role === 'admin' ? 'Администратор Modrinth' : user.role === 'moderator' ? 'Модератор Modrinth' : 'Участник Modrinth';
  const list = projects || [];
  const totalDownloads = totalOf(list, 'downloads');
  const totalFollowers = totalOf(list, 'followers');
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
      {list.length > 0 && !projectsLoading && (
        <div className="mr-user-stats">
          <div>
            <strong>{list.length}</strong>
            <span>{pluralRu(list.length, 'проект', 'проекта', 'проектов')}</span>
          </div>
          <div>
            <strong>{formatCount(totalDownloads)}</strong>
            <span>{pluralRu(totalDownloads, 'загрузка', 'загрузки', 'загрузок')}</span>
          </div>
          <div>
            <strong>{formatCount(totalFollowers)}</strong>
            <span>{pluralRu(totalFollowers, 'подписчик', 'подписчика', 'подписчиков')}</span>
          </div>
        </div>
      )}
      <div className="mr-user-projects-head">
        <span>Проекты</span>
        {onProjects && (
          <button type="button" className="btn-text" onClick={onProjects} disabled={projectsLoading}>
            <RefreshIcon width={13} height={13} /> {projectsLoading ? 'Обновление…' : 'Обновить'}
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
  const [meProjectsError, setMeProjectsError] = useState(null);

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
    loadProjectsFor(res.user, setMeProjects, setMeProjectsLoading, setMeProjectsError);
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
    loadProjectsFor(res.user, setMeProjects, setMeProjectsLoading, setMeProjectsError);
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
    loadProjectsFor(res.user, setMeProjects, setMeProjectsLoading, setMeProjectsError);
  }

  function logout() {
    try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
    setToken(''); setMe(null); setMeError(null); setMeProjects([]); setMeProjectsError(null);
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
              <UserCard user={me} projects={meProjects} projectsLoading={meProjectsLoading} projectsError={meProjectsError} badge="Это вы" onProjects={() => loadProjectsFor(me, setMeProjects, setMeProjectsLoading, setMeProjectsError)} />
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
              <Select
                value={shareId}
                onChange={setShareId}
                options={instances.map((i) => ({ value: i.id, label: i.name }))}
                className="mr-share-select"
                title="Сборка для экспорта"
              />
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
