import { useEffect, useMemo, useState } from 'react';
import Select, { LOADER_OPTIONS } from './Select.jsx';
import IconBuilder from './IconBuilder.jsx';
import IconFilePicker from './IconFilePicker.jsx';
import { bakeIconPng, pushRecentIconConfig, randomIconPair } from '../utils/iconGenerator.js';

export default function CreateInstanceModal({ onClose, onCreated }) {
  const [manifest, setManifest] = useState(null);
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
  const [error, setError] = useState(null);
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
    window.api.mc.versionManifest().then((m) => {
      setManifest(m);
      setMcVersion(m.latest.release);
    }).catch((e) => setError(e.message));
  }, []);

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

  async function handleCreate() {
    setError(null);
    if (!name.trim()) { setError('Придумайте название сборки'); return; }
    if (!isHorizon && !mcVersion) { setError('Выберите версию Minecraft'); return; }
    if (needsLoaderVersion && !loaderVersion) { setError('Выберите версию загрузчика'); return; }
    setBusy(true);
    try {
      const game = isHorizon
        ? { loader: 'horizon' }
        : { mcVersion, loader, loaderVersion: loader === 'vanilla' ? null : loaderVersion };
      let iconToken = draftIcon?.token || null;
      if (!iconToken) iconToken = await bakeIconPng(iconConfig);
      const instance = await window.api.instances.create({
        name: name.trim(),
        ...game,
        iconToken,
      });
      if (!draftIcon) pushRecentIconConfig(iconConfig);
      onCreated(instance);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal create-modal" onClick={(e) => e.stopPropagation()}>
        <h2>Создать сборку</h2>

        <div className="create-icon-hero" role="group" aria-label="Иконка сборки">
          <IconFilePicker icon={draftIcon?.icon || generatedIcon} onClick={pickIcon} disabled={busy || iconBusy} />
          <div className="create-icon-title">Иконка сборки</div>
          <div className="create-icon-sub">Сгенерируйте из фона и символа или выберите свой файл</div>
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
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Моя сборка" autoFocus />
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
              options={versionList.map((v) => ({ value: v.id, label: v.id, hint: v.type !== 'release' ? v.type : '' }))}
            />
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

        {error && <div className="error-text">{error}</div>}

        <div className="modal-actions">
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn btn-primary" onClick={handleCreate} disabled={busy || iconBusy}>
            {busy ? 'Создание…' : 'Создать'}
          </button>
        </div>
      </div>
    </div>
  );
}
