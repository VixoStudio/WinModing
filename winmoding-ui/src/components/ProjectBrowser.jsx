import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useResetScroll } from '../utils/useResetScroll.js';
import { searchProjects, getCategoryTags, getGameVersions } from '../api/modrinth.js';
import { categoryLabel, CATEGORY_HEADERS } from '../utils/categoryNames.js';
import PackCard from './PackCard.jsx';
import ModRow from './ModRow.jsx';
import Select from './Select.jsx';
import { SearchIcon, DownloadIcon, CheckIcon } from './Icons.jsx';

const TYPE_LABELS = { modpack: 'Сборки', mod: 'Моды', resourcepack: 'Текстурпаки', shader: 'Шейдеры' };
const PAGE = 30; // how many more each "Показать ещё" brings

// Same sorts as Modrinth's launcher; CurseForge has its own set of fields (sortField).
const MODRINTH_SORTS = [
  { value: 'relevance', label: 'Релевантность' },
  { value: 'downloads', label: 'Загрузки' },
  { value: 'follows', label: 'Подписки' },
  { value: 'newest', label: 'Новые' },
  { value: 'updated', label: 'Обновлённые' },
];
const CURSEFORGE_SORTS = [
  { value: '2', label: 'Популярность' },
  { value: '6', label: 'Загрузки' },
  { value: '11', label: 'Новые' },
  { value: '3', label: 'Обновлённые' },
];
const LOADERS = [
  { id: 'fabric', label: 'Fabric' },
  { id: 'forge', label: 'Forge' },
  { id: 'neoforge', label: 'NeoForge' },
  { id: 'quilt', label: 'Quilt' },
];
const SIDES = [{ id: 'client', label: 'Клиент' }, { id: 'server', label: 'Сервер' }];

const toggled = (set, value) => { const next = new Set(set); if (next.has(value)) next.delete(value); else next.add(value); return next; };

export default function ProjectBrowser({
  allowedTypes = ['modpack', 'mod'], initialType, onOpenProject, renderProjectAction, allowCurseForgeShaders = false, instances = [],
}) {
  const [platform, setPlatform] = useState('both');
  const [type, setType] = useState(initialType || allowedTypes[0]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('downloads');
  const [targetId, setTargetId] = useState('');
  const [downloading, setDownloading] = useState(new Set());
  const [downloaded, setDownloaded] = useState(new Set());
  const [quickMsg, setQuickMsg] = useState(null);
  const [mcVersion, setMcVersion] = useState('');
  const [loaders, setLoaders] = useState(new Set());
  const [sides, setSides] = useState(new Set());
  const [categories, setCategories] = useState(new Set());
  const [cfCategory, setCfCategory] = useState(null);
  const [results, setResults] = useState(null);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [allCategories, setAllCategories] = useState([]);
  const [cfCategories, setCfCategories] = useState([]);
  const [versions, setVersions] = useState([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const rootRef = useRef(null);
  const reqRef = useRef(0); // the latest request; answers of older ones are thrown away

  const filterable = true;
  const hasLoaders = type === 'mod' || type === 'modpack';

  useEffect(() => {
    if (platform === 'curseforge' && type === 'shader' && !allowCurseForgeShaders) setType('mod');
    setCategories(new Set());
    setCfCategory(null);
  }, [platform]);

  const clientInstances = useMemo(() => (instances || []).filter((i) => i.kind !== 'server' && i.game_edition !== 'bedrock'), [instances]);
  useEffect(() => {
    if (clientInstances.length && !clientInstances.some((i) => i.id === targetId)) {
      setTargetId(clientInstances[0].id);
    }
  }, [clientInstances, targetId]);

  // Switching the kind of project drops the filters that belong to the old kind.
  useEffect(() => { setCategories(new Set()); setCfCategory(null); if (!hasLoaders) setLoaders(new Set()); }, [type]);

  useEffect(() => { getCategoryTags().then(setAllCategories).catch(() => {}); }, []);
  useEffect(() => { getGameVersions().then(setVersions).catch(() => {}); }, []);

  useEffect(() => {
    if (platform !== 'curseforge') return;
    setCfCategories([]);
    window.api.curseforge.getCategories(type).then((res) => { if (res.ok) setCfCategories(res.categories); }).catch(() => {});
  }, [platform, type]);

  const categoryGroups = useMemo(() => {
    const groups = new Map();
    for (const c of allCategories) {
      if (c.project_type !== type) continue;
      if (!groups.has(c.header)) groups.set(c.header, []);
      groups.get(c.header).push(c);
    }
    // Texture-pack resolutions (8x-, 16x, 32x ... 512x+) in ascending order, not as text ("128x" before "16x")
    const resolutions = groups.get('resolutions');
    if (resolutions) resolutions.sort((a, b) => parseInt(a.name, 10) - parseInt(b.name, 10));
    return [...groups.entries()];
  }, [allCategories, type]);

  const filterKey = `${platform}|${type}|${query}|${sort}|${mcVersion}|${[...loaders]}|${[...sides]}|${[...categories]}|${cfCategory}`;
  useResetScroll(rootRef, [platform, type, query], renderProjectAction ? '.mod-presets' : '.main-content');

  // One page of results for the current search; `offset` > 0 appends to what is shown.
  async function fetchPage(offset) {
    const r = await window.api.catalog.search({
      query, projectType: type, limit: PAGE, offset, sort, source: platform,
      gameVersion: mcVersion || null,
      loader: [...loaders][0] || null,
      loaders: platform === 'curseforge' ? [] : [...loaders],
      categories: platform === 'curseforge' ? [] : [...categories],
      environments: platform === 'curseforge' ? [] : [...sides],
      categoryId: platform === 'curseforge' ? cfCategory : null,
    });
    if (!r.ok) throw new Error(r.error || 'Не удалось выполнить поиск');
    return { hits: r.hits || [], total: r.total || 0 };
  }

  async function quickDownload(p) {
    const key = `${p.platform}:${p.project_id}`;
    if (downloading.has(key)) return;
    setQuickMsg(null);
    const target = clientInstances.find((i) => i.id === targetId) || clientInstances[0] || null;
    setDownloading((prev) => new Set(prev).add(key));
    try {
      if (type === 'modpack') {
        const api = window.api[p.platform] || window.api.modrinth;
        const res = await api.installModpack(p, null);
        if (!res?.ok) throw new Error(res?.error || 'Не удалось скачать сборку');
        window.dispatchEvent(new CustomEvent('winmoding:instances-changed'));
        setDownloaded((prev) => new Set(prev).add(key));
        setQuickMsg(`Сборка «${p.title}» установлена.`);
        return;
      }
      if (!target) throw new Error('Сначала создайте сборку, в которую скачать ресурс');
      const versionsRes = await window.api.catalog.versions({
        projectId: p.project_id, platform: p.platform, gameVersion: target.mcVersion,
        loader: type === 'mod' ? (target.loader || '') : '',
      });
      if (!versionsRes.ok) throw new Error(versionsRes.error || 'Не удалось получить версии');
      const versions = versionsRes.versions || [];
      const picked = versions.find((v) => !target.loader || type !== 'mod' || (v.loaders || []).map((x) => String(x).toLowerCase()).includes(String(target.loader).toLowerCase())) || versions[0];
      if (!picked) throw new Error(`Нет версии для ${target.name}`);
      const file = (picked.files || [])[0] || {};
      const versionId = p.platform === 'curseforge' ? String(file.id || picked.id) : String(picked.id || file.id);
      const res = await window.api.catalog.install({ instanceId: target.id, projectId: p.project_id, platform: p.platform, versionId, projectType: type });
      if (!res?.ok) throw new Error(res?.error || 'Не удалось скачать');
      setDownloaded((prev) => new Set(prev).add(key));
      setQuickMsg(`«${p.title || p.name}» скачан в «${target.name}».`);
    } catch (e) {
      setQuickMsg(`Ошибка: ${e?.message || e}`);
    } finally {
      setDownloading((prev) => { const next = new Set(prev); next.delete(key); return next; });
    }
  }

  function quickButton(p) {
    const key = `${p.platform}:${p.project_id}`;
    const busy = downloading.has(key);
    const done = downloaded.has(key);
    return (
      <button
        className={`btn quick-download-btn ${done ? 'done' : 'btn-primary'}`}
        disabled={busy || done}
        onClick={(e) => { e.stopPropagation(); quickDownload(p); }}
        title={`Скачать в «${(clientInstances.find((i) => i.id === targetId) || {}).name || 'сборку'}»`}
      >
        {done ? <CheckIcon width={14} height={14} /> : <DownloadIcon width={14} height={14} />}
        {busy ? 'Скачивание…' : done ? 'Скачано' : 'Скачать'}
      </button>
    );
  }

  useEffect(() => {
    const id = ++reqRef.current;
    setResults(null);
    setError(null);
    setLoadingMore(false);
    const timer = setTimeout(async () => {
      try {
        const page = await fetchPage(0);
        if (id !== reqRef.current) return;
        setResults(page.hits);
        setTotal(page.total);
      } catch (e) {
        if (id === reqRef.current) setError(e.message);
      }
    }, 280);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  async function showMore() {
    if (loadingMore || !results) return;
    const id = reqRef.current;
    setLoadingMore(true);
    try {
      const page = await fetchPage(results.length);
      if (id !== reqRef.current) return;
      setResults((prev) => {
        const seen = new Set(prev.map((p) => p.project_id));
        return [...prev, ...page.hits.filter((p) => !seen.has(p.project_id))];
      });
      setTotal(page.total);
    } catch (e) {
      if (id === reqRef.current) setError(e.message);
    } finally {
      if (id === reqRef.current) setLoadingMore(false);
    }
  }

  const anyFilter = !!mcVersion || loaders.size > 0 || sides.size > 0 || categories.size > 0 || !!cfCategory;
  function resetFilters() { setMcVersion(''); setLoaders(new Set()); setSides(new Set()); setCategories(new Set()); setCfCategory(null); }

  const versionOptions = useMemo(() => [{ value: '', label: 'Любая' }, ...versions.map((v) => ({ value: v, label: v }))], [versions]);
  const hasMore = !!results && results.length < total;

  const sidebar = filterable && (
    <aside className="fp-sidebar sp-sidebar" id={filtersId} data-filters-open={filtersOpen}>
      <div className="fp-sidebar-header">
        <span className="fp-sidebar-title">Фильтры</span>
        {anyFilter && <button className="btn-text" onClick={resetFilters}>Сбросить</button>}
      </div>

      <div className="fp-filter-group">
        <div className="fp-filter-group-title">Версия игры</div>
        <div className="select-chip sp-version">
          <Select value={mcVersion} onChange={setMcVersion} options={versionOptions} />
        </div>
      </div>

      {hasLoaders && (
        <div className="fp-filter-group">
          <div className="fp-filter-group-title">Загрузчик</div>
          {LOADERS.map((l) => (
            <label className="fp-filter-checkbox" key={l.id}>
              <input type="checkbox" checked={loaders.has(l.id)} onChange={() => setLoaders((p) => toggled(p, l.id))} />
              <span>{l.label}</span>
            </label>
          ))}
          {platform === 'curseforge' && loaders.size > 1 && <div className="hint-text">CurseForge ищет по одному загрузчику — берётся первый.</div>}
        </div>
      )}

      {platform !== 'curseforge' && (type === 'mod' || type === 'modpack') && (
        <div className="fp-filter-group">
          <div className="fp-filter-group-title">Среда</div>
          {SIDES.map((s) => (
            <label className="fp-filter-checkbox" key={s.id}>
              <input type="checkbox" checked={sides.has(s.id)} onChange={() => setSides((p) => toggled(p, s.id))} />
              <span>{s.label}</span>
            </label>
          ))}
        </div>
      )}

      {platform !== 'curseforge' && categoryGroups.map(([header, cats]) => (
        <div className="fp-filter-group" key={header}>
          <div className="fp-filter-group-title">{CATEGORY_HEADERS[header] || header}</div>
          {cats.map((c) => (
            <label className="fp-filter-checkbox" key={c.name}>
              <input type="checkbox" checked={categories.has(c.name)} onChange={() => setCategories((p) => toggled(p, c.name))} />
              <span>{categoryLabel(c.name)}</span>
            </label>
          ))}
        </div>
      ))}

      {platform === 'curseforge' && cfCategories.length > 0 && (
        <div className="fp-filter-group">
          <div className="fp-filter-group-title">Категории</div>
          {cfCategories.map((c) => (
            <label className="fp-filter-checkbox" key={c.id}>
              <input type="radio" name="sp-cf-category" checked={cfCategory === c.id} onChange={() => setCfCategory(c.id)} />
              <span>{categoryLabel(c.name)}</span>
            </label>
          ))}
        </div>
      )}
    </aside>
  );

  return (
    <div ref={rootRef}>
      <div className="project-browser-tabs">
        <div className="pill-tabs">
          <button className={`pill-tab ${platform === 'both' ? 'active' : ''}`} onClick={() => setPlatform('both')}>Modrinth + CurseForge</button>
          <button className={`pill-tab ${platform === 'modrinth' ? 'active' : ''}`} onClick={() => setPlatform('modrinth')}>Modrinth</button>
          <button className={`pill-tab ${platform === 'curseforge' ? 'active' : ''}`} onClick={() => setPlatform('curseforge')}>CurseForge</button>
        </div>

        {allowedTypes.length > 1 && <div className="search-tabs">
          {allowedTypes.filter((t) => !(platform === 'curseforge' && t === 'shader' && !allowCurseForgeShaders)).map((t) => (
            <button key={t} className={`search-tab ${type === t ? 'active' : ''}`} onClick={() => setType(t)}>
              {TYPE_LABELS[t]}
            </button>
          ))}
        </div>}
      </div>

      <div className="sp-search-controls">
        <div className="search-bar">
          <SearchIcon width={18} height={18} />
          <input
            autoFocus
            aria-label="Поиск проектов"
            placeholder={`Поиск: ${TYPE_LABELS[type].toLowerCase()}…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {renderProjectAction && filterable && (
          <button className="btn sp-compact-filters" aria-controls={filtersId} aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}>
            {anyFilter ? 'Фильтры ✓' : 'Фильтры'}
          </button>
        )}
      </div>

      <div className="sp-body">
        {sidebar}

        <div className="sp-main">
          {filterable && (
            <div className="fp-filter-row">
              <div className="select-chip">
                Сортировка:
                <Select value={sort} onChange={setSort} options={MODRINTH_SORTS} />
              </div>
              {clientInstances.length > 0 && type !== 'modpack' && (
                <div className="select-chip sp-target-chip">
                  Скачивать в:
                  <Select
                    value={targetId}
                    onChange={setTargetId}
                    options={clientInstances.map((i) => ({ value: i.id, label: i.name }))}
                  />
                </div>
              )}
              {results && !error && <span className="hint-text">Найдено: {total.toLocaleString('ru-RU')}</span>}
            </div>
          )}
          {quickMsg && <div className="hint-text sp-quick-msg">{quickMsg}</div>}

          {error && (
            <div style={{ marginBottom: 12 }}>
              <div className="error-text">{error}</div>
            </div>
          )}

          {error && !results ? null : results === null ? (
            <div className="progress-label">Загрузка…</div>
          ) : type === 'modpack' ? (
            <div className="pack-grid">
              {results.map((p) => (
                <PackCard
                  key={`${p.platform}:${p.project_id}`}
                  project={p}
                  onClick={() => onOpenProject(p.project_id, type, p.platform)}
                  onDownload={() => quickDownload(p)}
                  downloading={downloading.has(`${p.platform}:${p.project_id}`)}
                  downloaded={downloaded.has(`${p.platform}:${p.project_id}`)}
                />
              ))}
              {results.length === 0 && <div className="empty-state">Ничего не найдено.</div>}
            </div>
          ) : (
            <div className="mod-list">
              {results.map((p) => (
                <ModRow key={`${p.platform}:${p.project_id}`} project={p}
                  action={renderProjectAction?.(p, type) || quickButton(p)}
                  onClick={() => onOpenProject(p.project_id, type, p.platform, p)} />
              ))}
              {results.length === 0 && <div className="empty-state">Ничего не найдено.</div>}
            </div>
          )}

          {hasMore && (
            <div className="sp-more">
              <button className="btn" onClick={showMore} disabled={loadingMore}>
                {loadingMore ? 'Загрузка…' : 'Показать ещё'}
              </button>
              <span className="hint-text">Показано {results.length} из {total.toLocaleString('ru-RU')}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
