import { useEffect, useMemo, useState } from 'react';
import Select, { LOADER_OPTIONS } from './Select.jsx';
import IconBuilder from './IconBuilder.jsx';
import IconFilePicker from './IconFilePicker.jsx';
import { bakeIconPng, pushRecentIconConfig, randomIconPair } from '../utils/iconGenerator.js';
import { installOptimizationMods, optimizationAvailable, optimizationListFor } from '../utils/optimize.js';
import { wmAlert } from '../utils/dialog.js';
import './settings-transfer.css';

export default function CreateInstanceModal({ onClose, onCreated }) {
  const [manifest, setManifest] = useState(null);
  const [manifestError, setManifestError] = useState(null);
  const [manifestTick, setManifestTick] = useState(0);
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [name, setName] = useState('');
  const [mcVersion, setMcVersion] = useState('');
  // 'minecraft' (the usual game, with a mod loader) or 'horizon' (Minecraft rewritten in Rust).
  const [kind, setKind] = useState('minecraft');
  const [loader, setLoader] = useState('vanilla');
  const [loaderVersions, setLoaderVersions] = useState([]);
  const [loaderVersion, setLoaderVersion] = useState('');
  const [loaderError, setLoaderError] = useState(null); // why the list of loader versions did not load
  const [loaderLoading, setLoaderLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(null);
  const [error, setError] = useState(null);
  const [preinstallMillida, setPreinstallMillida] = useState(true);
  const [autoOptimize, setAutoOptimize] = useState(true);
  const [iconConfig, setIconConfig] = useState(() => randomIconPair());
  const [generatedIcon, setGeneratedIcon] = useState(null);
  const [draftIcon, setDraftIcon] = useState(null);
  const [iconBusy, setIconBusy] = useState(false);
  const [iconError, setIconError] = useState(null);

  useEffect(() => {
    let alive = true;
    bakeIconPng(iconConfig).then((url) => { if (alive) setGeneratedIcon(url); }).catch(() => {});
    return () => { alive = false; };
  }, [iconConfig.backgroundId, iconConfig.symbolId]);

  async function pickIcon() {
    setIconBusy(true);
    setIconError(null);
    try {
      const result = await window.api.instances.pickDraftIcon();
      if (result.ok) {
        setDraftIcon(result);
      } else if (!result.canceled) {
        setIconError(result.error || 'Не удалось открыть иконку.');
      }
    } catch {
      setIconError('Не удалось открыть иконку.');
    } finally {
      setIconBusy(false);
    }
  }

  function changeIconConfig(next) {
    setIconConfig(next);
    setDraftIcon(null);
    setIconError(null);
  }

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape' && !busy) { e.preventDefault(); onClose?.(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  useEffect(() => {
    let alive = true;
    setManifestError(null);
    window.api.mc.versionManifest().then((m) => {
      if (!alive) return;
      setManifest(m);
      setMcVersion(m.latest.release);
    }).catch((e) => {
      if (alive) setManifestError(String(e?.message || e || 'Не удалось загрузить список версий'));
    });
    return () => { alive = false; };
  }, [manifestTick]);

  const versionList = useMemo(() => {
    if (!manifest) return [];
    return manifest.versions.filter((v) => showSnapshots || v.type === 'release');
  }, [manifest, showSnapshots]);

  const LOADER_FETCHERS = {
    fabric: window.api.mc.fabricLoaders,
    quilt: window.api.mc.quiltLoaders,
    forge: window.api.mc.forgeLoaders,
    neoforge: window.api.mc.neoforgeLoaders,
  };

  useEffect(() => {
    if (!mcVersion) return;
    setLoaderVersion('');
    setLoaderError(null);
    const fetcher = LOADER_FETCHERS[loader];
    let alive = true; // a late answer for a version the user has already left must not overwrite the list
    if (fetcher) {
      setLoaderLoading(true);
      fetcher(mcVersion).then((list) => {
        if (!alive) return;
        setLoaderVersions(list);
        const stable = list.find((l) => l.stable) || list[0];
        if (stable) setLoaderVersion(stable.loaderVersion);
      }).catch((e) => {
        if (!alive) return;
        setLoaderVersions([]);
        // Electron prefixes the message ("Error invoking remote method …: Error: …")
        setLoaderError(String(e && e.message ? e.message : e).replace(/^Error invoking remote method '[^']*': (Error: )?/, ''));
      }).finally(() => { if (alive) setLoaderLoading(false); });
    } else {
      setLoaderVersions([]);
      setLoaderLoading(false);
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loader, mcVersion]);

  const isHorizon = kind === 'horizon';
  const needsLoaderVersion = !isHorizon && loader !== 'vanilla';
  const isVanilla = loader === 'vanilla';
  const modSupported = !isHorizon && ['fabric', 'quilt', 'forge', 'neoforge'].includes(loader);
  const millidaAvailable = modSupported && !!mcVersion && !/[a-zA-Z]/.test(mcVersion);
  const optimizeAvailable = modSupported && optimizationAvailable(loader) && !!mcVersion;
  // Блок предустановок показываем всегда в Minecraft Java: для Vanilla пункты видны, но выключены с подсказкой.
  const showPreinstall = !isHorizon;
  const millidaHint = millidaAvailable
    ? 'Официальный мод Millida, а для Fabric/Quilt — и Fabric API. При первом выборе набора визуалы заработают сразу.'
    : isVanilla
      ? 'Доступно для Fabric, Quilt, Forge и NeoForge — выберите загрузчик модов.'
      : !mcVersion
        ? 'Сначала выберите версию Minecraft.'
        : 'Недоступно для предварительных версий Minecraft';
  const optimizeHint = optimizeAvailable
    ? 'Sodium / Embeddium, Lithium, FerriteCore и другие главные моды FPS — под выбранную версию и загрузчик.'
    : isVanilla
      ? 'Доступно для Fabric, Quilt, Forge и NeoForge — выберите загрузчик модов.'
      : 'Недоступно для выбранной версии';

  async function handleCreate() {
    setError(null);
    if (!name.trim()) { setError('Придумайте название сборки'); return; }
    if (name.trim().length > 64) { setError('Название — не больше 64 символов'); return; }
    if (!isHorizon && !mcVersion) { setError('Выберите версию Minecraft'); return; }
    if (needsLoaderVersion && !loaderVersion) { setError('Выберите версию загрузчика'); return; }
    setBusy(true);
    setStage('Создание сборки…');
    try {
      const game = isHorizon
        ? { loader: 'horizon' }
        : { mcVersion, loader, loaderVersion: loader === 'vanilla' ? null : loaderVersion };
      let iconToken = draftIcon?.token || null;
      if (!iconToken) {
        try { iconToken = await bakeIconPng(iconConfig); } catch { iconToken = null; }
      }
      const instance = await window.api.instances.create({
        name: name.trim(),
        ...game,
        iconToken,
      });
      const warnings = [];
      if (millidaAvailable && preinstallMillida) {
        setStage('Установка мода Millida…');
        try {
          const modRes = await window.api.millidaMod?.install?.(instance.id);
          if (!modRes?.ok) warnings.push('мод Millida: ' + (modRes?.error || 'не удалось установить'));
        } catch (e) {
          warnings.push('мод Millida: ' + (e?.message || e || 'не удалось установить'));
        }
      }
      if (optimizeAvailable && autoOptimize) {
        setStage('Установка модов оптимизации…');
        try {
          const names = new Map(optimizationListFor(loader).map((m) => [m.id, m.name]));
          names.set('fabric-api', 'Fabric API');
          const res = await installOptimizationMods(instance, {
            onState: (id, state) => {
              const label = names.get(id) || id;
              if (state === 'search') setStage('Оптимизация: ' + label + ' — ищу версию…');
              else if (state === 'install') setStage('Оптимизация: ' + label + ' — установка…');
            },
          });
          const rows = Object.values(res.results || {});
          const done = rows.filter((r) => r.state === 'done' || r.state === 'have').length;
          const errors = rows.filter((r) => r.state === 'error');
          if (errors.length) warnings.push('моды оптимизации: ' + errors.map((r) => r.name + ' — ' + r.error).join('; '));
          else if (done === 0 && rows.length > 0) warnings.push('моды оптимизации: для этой версии не нашлось подходящих сборок');
        } catch (e) {
          warnings.push('моды оптимизации: ' + (e?.message || e || 'не удалось установить'));
        }
      }
      if (!draftIcon) pushRecentIconConfig(iconConfig);
      if (warnings.length) {
        await wmAlert('Сборка создана, но не всё удалось установить:\n• ' + warnings.join('\n• ') + '\n\nЭто можно повторить позже в разделе «Контент» сборки.');
      }
      onCreated(instance);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setStage(null);
    }
  }

  return (
    <div className="modal-overlay" onClick={() => { if (!busy) onClose?.(); }}>
      <div className="modal create-modal" onClick={(e) => e.stopPropagation()}>
        <h2>Создать сборку</h2>

        <div className="create-icon-hero" role="group" aria-label="Иконка сборки">
          <IconFilePicker icon={draftIcon?.icon || generatedIcon} onClick={pickIcon} disabled={busy || iconBusy} />
          <div className="create-icon-title">Иконка сборки</div>
          <div className="create-icon-sub">Нажмите на иконку, чтобы выбрать свой файл, или сгенерируйте её из фона и символа</div>
          <IconBuilder
            value={iconConfig}
            onChange={changeIconConfig}
            preview={generatedIcon}
            disabled={busy || iconBusy}
            title="Сгенерировать иконку"
            showPreview={false}
          />
          {iconError && <div className="error-text">{iconError}</div>}
        </div>

        <div className="field">
          <label>Название</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Моя сборка" maxLength={64} autoFocus />
        </div>

        <div className="field">
          <label>Игра</label>
          <Select
            value={kind}
            onChange={setKind}
            options={[
              { value: 'minecraft', label: 'Minecraft Java' },
              { value: 'horizon', label: 'Rust (Horizon)' },
            ]}
          />
          {isHorizon && (
            <div className="field-hint">
              Horizon — Minecraft Java, переписанный на Rust. Лаунчер сам скачает последнюю сборку, Java и файлы Mojang.
              Первый запуск займёт несколько минут.
            </div>
          )}
        </div>

        {!isHorizon && (
          <div className="field">
            <label>Загрузчик модов</label>
            <Select value={loader} onChange={setLoader} options={LOADER_OPTIONS} />
          </div>
        )}

        {!isHorizon && (
          <div className="field">
            <div className="field-label-row">
              <label style={{ marginBottom: 0 }}>Версия Minecraft</label>
              <label className="snapshot-toggle">
                показывать снапшоты
                <input type="checkbox" className="switch small" checked={showSnapshots} onChange={(e) => setShowSnapshots(e.target.checked)} />
              </label>
            </div>
            <Select
              value={mcVersion}
              onChange={setMcVersion}
              disabled={!manifest}
              placeholder={manifestError ? 'Список не загрузился' : 'Загрузка списка версий…'}
              options={versionList.map((v) => ({ value: v.id, label: v.id, hint: v.type !== 'release' ? v.type : '' }))}
            />
            {manifestError && (
              <div className="error-text" style={{ marginTop: 8 }}>
                Не удалось загрузить список версий Minecraft.{' '}
                <button type="button" className="btn-text" onClick={() => setManifestTick((v) => v + 1)}>Повторить</button>
              </div>
            )}
          </div>
        )}

        {needsLoaderVersion && (
          <div className="field">
            <label>Версия загрузчика</label>
            <Select
              value={loaderVersion}
              onChange={setLoaderVersion}
              disabled={loaderVersions.length === 0}
              placeholder={loaderLoading ? 'Загрузка списка…' : loaderError ? 'Список не загрузился' : 'Нет доступных версий'}
              options={loaderVersions.map((l) => ({ value: l.loaderVersion, label: l.loaderVersion, hint: l.stable ? '' : 'нестабильная' }))}
            />
            {loaderError && (
              <div className="error-text" style={{ marginTop: 8 }}>
                {loaderError}{' '}
                <button type="button" className="btn-text" onClick={() => { const v = mcVersion; setMcVersion(''); setTimeout(() => setMcVersion(v), 0); }}>Повторить</button>
              </div>
            )}
            {(loader === 'forge' || loader === 'neoforge') && (
              <div className="field-hint">
                При первом запуске сборки будет скачан и запущен официальный установщик {loader === 'forge' ? 'Forge' : 'NeoForge'} — это может занять больше времени, чем обычный запуск.
              </div>
            )}
          </div>
        )}

        {showPreinstall && (
          <div className="field create-preinstall">
            <label>Что установить сразу</label>
            <label className={`create-opt ${millidaAvailable && preinstallMillida ? 'on' : ''} ${!millidaAvailable ? 'disabled' : ''}`}>
              <input
                type="checkbox"
                className="switch small"
                checked={millidaAvailable && preinstallMillida}
                disabled={busy || !millidaAvailable}
                onChange={(e) => setPreinstallMillida(e.target.checked)}
              />
              <span>
                <b>Мод Millida (визуалы)</b>
                <i>{millidaHint}</i>
              </span>
            </label>
            <label className={`create-opt ${optimizeAvailable && autoOptimize ? 'on' : ''} ${!optimizeAvailable ? 'disabled' : ''}`}>
              <input
                type="checkbox"
                className="switch small"
                checked={optimizeAvailable && autoOptimize}
                disabled={busy || !optimizeAvailable}
                onChange={(e) => setAutoOptimize(e.target.checked)}
              />
              <span>
                <b>Авто-оптимизация</b>
                <i>{optimizeHint}</i>
              </span>
            </label>
          </div>
        )}

        {error && <div className="error-text">{error}</div>}

        <div className="modal-actions">
          <button className="btn" onClick={onClose} disabled={busy}>Отмена</button>
          <button className="btn btn-primary" onClick={handleCreate} disabled={busy || iconBusy}>
            {busy ? (stage || 'Создание…') : 'Создать'}
          </button>
        </div>
      </div>
    </div>
  );
}
