// Подбор и установка главных модов оптимизации под загрузчик и версию сборки.
// Используется и в окне «Оптимизация», и при создании профиля (галочка «Авто-оптимизация»).

// Curated performance mods, per loader. `slugs` are Modrinth project slugs
// tried in order (the first one that has a build for this Minecraft version
// wins) — e.g. Sodium on newer NeoForge, Embeddium on older Forge.
const FABRIC_LIST = [
  { id: 'render', name: 'Sodium', slugs: ['sodium'], desc: 'Главное ускорение графики — заметно поднимает FPS.', on: true },
  { id: 'logic', name: 'Lithium', slugs: ['lithium'], desc: 'Оптимизация игровой логики и генерации мира.', on: true },
  { id: 'memory', name: 'FerriteCore', slugs: ['ferrite-core'], desc: 'Сильно снижает потребление оперативной памяти.', on: true },
  { id: 'immediate', name: 'ImmediatelyFast', slugs: ['immediatelyfast'], desc: 'Быстрее рисует интерфейс, текст и частицы.', on: true },
  { id: 'culling', name: 'Entity Culling', slugs: ['entityculling'], desc: 'Не рисует существ и блоки-сущности, которых не видно.', on: true },
  { id: 'modernfix', name: 'ModernFix', slugs: ['modernfix'], desc: 'Быстрее запуск игры, меньше памяти, исправления утечек.', on: true },
  { id: 'extra', name: 'Sodium Extra', slugs: ['sodium-extra'], desc: 'Дополнительные настройки графики для Sodium.', on: false },
  { id: 'dynfps', name: 'Dynamic FPS', slugs: ['dynamic-fps'], desc: 'Снижает FPS, когда окно игры не в фокусе.', on: false },
  { id: 'iris', name: 'Iris Shaders', slugs: ['iris'], desc: 'Поддержка шейдеров (сами шейдерпаки ставятся отдельно).', on: false },
];

const FORGE_LIST = [
  { id: 'render', name: 'Embeddium', slugs: ['embeddium'], desc: 'Ускорение графики (форк Sodium для Forge).', on: true },
  { id: 'memory', name: 'FerriteCore', slugs: ['ferrite-core'], desc: 'Сильно снижает потребление оперативной памяти.', on: true },
  { id: 'immediate', name: 'ImmediatelyFast', slugs: ['immediatelyfast'], desc: 'Быстрее рисует интерфейс, текст и частицы.', on: true },
  { id: 'culling', name: 'Entity Culling', slugs: ['entityculling'], desc: 'Не рисует существ, которых не видно.', on: true },
  { id: 'modernfix', name: 'ModernFix', slugs: ['modernfix'], desc: 'Быстрее запуск игры, меньше памяти.', on: true },
  { id: 'dynfps', name: 'Dynamic FPS', slugs: ['dynamic-fps'], desc: 'Снижает FPS, когда окно игры не в фокусе.', on: false },
];

const NEOFORGE_LIST = FORGE_LIST.map((m) => (m.id === 'render'
  ? { ...m, name: 'Sodium / Embeddium', slugs: ['sodium', 'embeddium'], desc: 'Ускорение графики — Sodium, а на старых версиях Embeddium.' }
  : m));

export function optimizationListFor(loader) {
  if (loader === 'fabric' || loader === 'quilt') return FABRIC_LIST;
  if (loader === 'neoforge') return NEOFORGE_LIST;
  if (loader === 'forge') return FORGE_LIST;
  return [];
}

export function optimizationAvailable(loader) {
  return optimizationListFor(loader).length > 0;
}

// Newest compatible file for a project on this instance's loader + version,
// preferring releases over betas/alphas.
async function findVersion(slug, mcVersion, loaders) {
  const params = new URLSearchParams({
    loaders: JSON.stringify(loaders),
    game_versions: JSON.stringify([mcVersion]),
  });
  const res = await window.api.modrinth.fetchJson(`/project/${encodeURIComponent(slug)}/version?${params}`).catch(() => null);
  if (!res || !res.ok) {
    if (res?.status === 404) return null;
    throw new Error(res?.error || 'Modrinth недоступен — проверьте соединение');
  }
  const versions = Array.isArray(res.data) ? res.data : [];
  if (!versions.length) return null;
  const rank = { release: 0, beta: 1, alpha: 2 };
  versions.sort((a, b) => (rank[a.version_type] - rank[b.version_type])
    || (new Date(b.date_published) - new Date(a.date_published)));
  return versions[0];
}

function primaryFile(version) {
  const f = version.files.find((x) => x.primary) || version.files[0];
  return { url: f.url, filename: f.filename, sha1: f.hashes?.sha1, size: f.size };
}

/**
 * Устанавливает выбранные моды оптимизации (по умолчанию — главные с `on: true`).
 * Возвращает { anyInstalled, results, items }; прогресс отдаётся через onState(id, state, text).
 */
export async function installOptimizationMods(instance, { selectedIds, onState } = {}) {
  const items = optimizationListFor(instance.loader);
  if (!items.length) return { anyInstalled: false, results: {}, items };
  const selected = selectedIds ? new Set(selectedIds) : new Set(items.filter((m) => m.on).map((m) => m.id));
  const report = (id, state, text) => { try { onState?.(id, state, text); } catch { /* progress callback must not break install */ } };
  const loaders = instance.loader === 'quilt' ? ['quilt', 'fabric'] : [instance.loader];

  // What is already in the instance, by Modrinth project id and by file name.
  const listRes = await window.api.content.list(instance.id);
  const installedProjects = new Set();
  const installedFiles = new Set();
  for (const it of listRes.ok ? listRes.items : []) {
    if (it.kind !== 'mod') continue;
    if (it.resolved?.projectId) installedProjects.add(it.resolved.projectId);
    installedFiles.add(it.filename.replace(/\.disabled$/, ''));
  }

  // Installs one version plus the mods it requires (one level deep).
  async function installVersion(version, depth = 0) {
    const file = primaryFile(version);
    if (installedProjects.has(version.project_id) || installedFiles.has(file.filename)) return false;
    // project_id + version.id: the Modrinth installer downloads this exact version (and its deps).
    const res = await window.api.modrinth.installMod(instance.id, { ...file, project_id: version.project_id }, 'mod', version.id);
    if (!res.ok) throw new Error(res.error || 'не удалось скачать');
    installedProjects.add(version.project_id);
    installedFiles.add(file.filename);
    if (depth < 1) {
      for (const dep of version.dependencies || []) {
        if (dep.dependency_type !== 'required' || !dep.project_id || installedProjects.has(dep.project_id)) continue;
        // eslint-disable-next-line no-await-in-loop
        const depVersion = await findVersion(dep.project_id, instance.mcVersion, loaders);
        // eslint-disable-next-line no-await-in-loop
        if (depVersion) await installVersion(depVersion, depth + 1);
      }
    }
    return true;
  }

  // Fabric API нужен большинству модов оптимизации (и Entity Culling явно зависит от него):
  // ставим его первым на Fabric/Quilt, чтобы оптимизация работала и без предустановки Millida.
  if (instance.loader === 'fabric' || instance.loader === 'quilt') {
    try {
      report('fabric-api', 'search');
      const apiVersion = await findVersion('fabric-api', instance.mcVersion, loaders);
      if (apiVersion && !installedProjects.has(apiVersion.project_id)) {
        report('fabric-api', 'install', apiVersion.version_number);
        await installVersion(apiVersion);
        report('fabric-api', 'done', apiVersion.version_number);
      } else if (apiVersion) {
        report('fabric-api', 'have', apiVersion.version_number);
      }
    } catch { /* если Fabric API не установился, оптимизация всё равно попробует остальные моды */ }
  }

  let anyInstalled = false;
  const results = {};
  for (const mod of items) {
    if (!selected.has(mod.id)) continue;
    try {
      report(mod.id, 'search');
      let version = null;
      for (const slug of mod.slugs) {
        // eslint-disable-next-line no-await-in-loop
        version = await findVersion(slug, instance.mcVersion, loaders);
        if (version) break;
      }
      if (!version) {
        results[mod.id] = { state: 'none', name: mod.name };
        report(mod.id, 'none');
        continue;
      }
      if (installedProjects.has(version.project_id)) {
        results[mod.id] = { state: 'have', name: mod.name, version: version.version_number };
        report(mod.id, 'have', version.version_number);
        continue;
      }
      report(mod.id, 'install', version.version_number);
      // eslint-disable-next-line no-await-in-loop
      const added = await installVersion(version);
      results[mod.id] = { state: added ? 'done' : 'have', name: mod.name, version: version.version_number };
      report(mod.id, added ? 'done' : 'have', version.version_number);
      if (added) anyInstalled = true;
    } catch (err) {
      const message = String((err && err.message) || err || 'ошибка');
      results[mod.id] = { state: 'error', name: mod.name, error: message };
      report(mod.id, 'error', message);
    }
  }
  return { anyInstalled, results, items };
}
