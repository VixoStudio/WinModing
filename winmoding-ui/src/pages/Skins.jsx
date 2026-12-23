import { useEffect, useMemo, useRef, useState } from 'react';
import { SkinViewer, IdleAnimation } from 'skinview3d';
import SkinFace from '../components/SkinFace.jsx';
import { PlusIcon, TrashIcon } from '../components/Icons.jsx';
import { detectVariant } from '../utils/skinVariant.js';
import { disposeViewer } from '../utils/disposeViewer.js';
import { SKIN_LIBRARY_CHANGED } from '../utils/defaultSkin.js';
import '../skins-simple.css';
import { wmConfirm } from '../utils/dialog.js';

export default function Skins({ account }) {
  const canvasRef = useRef(null);
  const viewerRef = useRef(null);
  const fileRef = useRef(null);
  const [skins, setSkins] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [nickQuery, setNickQuery] = useState('');
  const [nickBusy, setNickBusy] = useState(false);
  const accountId = account?.account_id || account?.id || '';

  const load = async (keepSelection = false) => {
    try {
      const list = (await window.api.skins.list()) || [];
      setSkins(list);
      window.dispatchEvent(new CustomEvent(SKIN_LIBRARY_CHANGED, { detail: list }));
      setSelectedId((cur) => {
        if (keepSelection && cur && list.some((s) => s.id === cur)) return cur;
        return list[0]?.id || null;
      });
    } catch {
      setSkins([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? skins.filter((s) => s.name.toLowerCase().includes(q)) : skins;
  }, [skins, query]);

  const selected = skins.find((s) => s.id === selectedId) || null;
  const isMicrosoft = account?.type === 'microsoft';

  useEffect(() => {
    if (!canvasRef.current) return undefined;
    const viewer = new SkinViewer({ canvas: canvasRef.current, width: 420, height: 520, fov: 50, zoom: 0.9 });
    viewer.animation = new IdleAnimation();
    viewer.animation.speed = 0.45;
    viewer.controls.enableZoom = false;
    viewer.autoRotate = true;
    viewer.autoRotateSpeed = 0.8;
    viewerRef.current = viewer;
    return () => { disposeViewer(viewer); viewerRef.current = null; };
  }, []);

  const previewSkin = selected || skins[0] || null;
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return undefined;
    let alive = true;
    if (!previewSkin?.dataUrl) { viewer.resetSkin?.(); return undefined; }
    viewer.loadSkin(previewSkin.dataUrl, { model: previewSkin.variant === 'slim' ? 'slim' : 'default' }).catch(() => {
      if (alive) setError('Не удалось показать скин в предпросмотре.');
    });
    return () => { alive = false; };
  }, [previewSkin?.id, previewSkin?.variant]);

  async function onPickFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/^image\/png$/i.test(file.type) && !/\.png$/i.test(file.name)) {
      setError('Нужен PNG-файл скина (64×64 или 64×32).');
      return;
    }
    if (file.size > 2 * 1024 * 1024) { setError('Файл скина больше 2 МБ.'); return; }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
        reader.readAsDataURL(file);
      });
      const variant = await detectVariant(dataUrl);
      const name = file.name.replace(/\.png$/i, '') || 'skin';
      const res = await window.api.skins.addFromFile(name, dataUrl, variant === 'slim' ? 'slim' : 'classic');
      if (!res?.ok) throw new Error(res?.error || 'Не удалось сохранить скин');
      await load(false);
      if (res.skin?.id) setSelectedId(res.skin.id);
      setNotice('Скин добавлен в библиотеку.');
    } catch (e) {
      setError(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function searchNickname() {
    const nick = nickQuery.trim();
    if (!nick || nickBusy) return;
    setError(null);
    setNotice(null);
    setNickBusy(true);
    try {
      const res = await window.api.skins.fetchPlayer(nick);
      if (!res?.ok) throw new Error(res?.error || 'Игрок не найден');
      const variant = await detectVariant(res.data);
      const saved = await window.api.skins.addFromFile(res.name || nick, res.data, variant === 'slim' ? 'slim' : 'classic');
      if (!saved?.ok) throw new Error(saved?.error || 'Не удалось сохранить скин');
      await load(false);
      if (saved.skin?.id) setSelectedId(saved.skin.id);
      setNotice(`Скин игрока ${res.name || nick} найден и добавлен в библиотеку.`);
    } catch (e) {
      setError(String(e?.message || e));
    } finally {
      setNickBusy(false);
    }
  }

  async function removeSkin(skin) {
    if (!await wmConfirm(`Удалить скин «${skin.name}» из библиотеки?`)) return;
    setError(null);
    setNotice(null);
    const res = await window.api.skins.delete(skin.id);
    if (!res?.ok) { setError(res?.error || 'Не удалось удалить скин'); return; }
    await load(true);
  }

  async function toggleVariant(skin) {
    setError(null);
    const next = skin.variant === 'slim' ? 'classic' : 'slim';
    const res = await window.api.skins.setVariant(skin.id, next);
    if (!res?.ok) { setError(res?.error || 'Не удалось изменить модель'); return; }
    await load(true);
  }

  async function applyToAccount() {
    if (!selected) return;
    setError(null);
    setNotice(null);
    if (!account) { setError('Нет активного аккаунта'); return; }
    setBusy(true);
    try {
      if (isMicrosoft && accountId) {
        const res = await window.api.skins.applyMs(accountId, selected.dataUrl, selected.variant);
        if (!res?.ok) throw new Error(res?.error || 'Minecraft не принял скин');
        setNotice('Скин отправлен в Minecraft. Изменение появится в игре через несколько секунд.');
      } else {
        const res = await window.api.skins.wear(account, selected);
        if (!res?.ok) throw new Error(res?.error || 'Не удалось применить скин');
        setNotice(`Скин «${selected.name}» применён к аккаунту ${account.name}.`);
      }
    } catch (e) {
      setError(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function resetAccountSkin() {
    if (!account || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (isMicrosoft && accountId) {
        const res = await window.api.skins.resetMs(accountId);
        if (!res?.ok) throw new Error(res?.error || 'Minecraft не принял сброс скина');
      } else {
        await window.api.skins.clearWorn(account);
      }
      setNotice('Скин сброшен на стандартный.');
    } catch (e) {
      setError(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="skins-page">
      <div className="page-header">
        <h1>Скины</h1>
        <div className="skins-head-actions">
          <input ref={fileRef} type="file" accept="image/png" hidden onChange={onPickFile} />
          <button className="btn btn-primary" onClick={() => fileRef.current?.click()} disabled={busy}>
            <PlusIcon width={16} height={16} /> {busy ? 'Сохранение…' : 'Добавить скин'}
          </button>
        </div>
      </div>

      {error && <div className="error-text skins-msg">{error}</div>}
      {notice && <div className="hint-text skins-msg">{notice}</div>}

      <div className="skins-layout">
        <div className="skins-preview-card">
          <div className="skins-preview-stage">
            <canvas ref={canvasRef} width={420} height={520} />
          </div>
          <div className="skins-preview-info">
            <div className="skins-preview-name">{previewSkin ? previewSkin.name : 'Нет скина в библиотеке'}</div>
            {previewSkin && (
              <div className="skins-preview-meta">
                Модель: {previewSkin.variant === 'slim' ? 'Slim (тонкие руки)' : 'Classic (широкие руки)'}
              </div>
            )}
            <div className="skins-preview-actions">
              <button className="btn btn-primary" onClick={applyToAccount} disabled={!selected || busy}>
                Применить к аккаунту
              </button>
              {previewSkin && (
                <button className="btn" onClick={() => toggleVariant(previewSkin)} disabled={busy}>
                  {previewSkin.variant === 'slim' ? 'Сделать Classic' : 'Сделать Slim'}
                </button>
              )}
              {account && (
                <button className="btn" onClick={resetAccountSkin} disabled={busy}>Сбросить скин</button>
              )}
            </div>
            {!isMicrosoft && (
              <div className="hint-text" style={{ marginTop: 8 }}>
                Скин применяется к активному аккаунту «{account?.name || '—'}»: обновится голова в лаунчере.
              </div>
            )}
          </div>
        </div>

        <div className="skins-library">
          <div className="skins-mcskin">
            <input
              placeholder="Ник игрока — поиск скина (Minecraft / mcskin)"
              value={nickQuery}
              maxLength={16}
              onChange={(e) => setNickQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') searchNickname(); }}
            />
            <button className="btn btn-primary" onClick={searchNickname} disabled={nickBusy || !nickQuery.trim()}>
              {nickBusy ? 'Поиск…' : 'Найти скин'}
            </button>
          </div>
          <div className="search-bar">
            <input placeholder="Поиск по библиотеке скинов…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {loading ? (
            <div className="progress-label">Загрузка библиотеки…</div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <p>{skins.length === 0 ? 'В библиотеке пока нет скинов. Нажмите «Добавить скин» и выберите PNG.' : 'Ничего не найдено.'}</p>
            </div>
          ) : (
            <div className="skins-grid">
              {filtered.map((skin) => (
                <div
                  key={skin.id}
                  className={`skin-card ${skin.id === selectedId ? 'active' : ''}`}
                  onClick={() => setSelectedId(skin.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedId(skin.id); }}
                >
                  <div className="skin-card-face">
                    <SkinFace src={skin.dataUrl} size={72} />
                  </div>
                  <div className="skin-card-body">
                    <div className="skin-card-name" title={skin.name}>{skin.name}</div>
                    <div className="skin-card-type">{skin.variant === 'slim' ? 'Slim' : 'Classic'}</div>
                  </div>
                  <button
                    className="skin-card-delete"
                    title="Удалить скин"
                    onClick={(e) => { e.stopPropagation(); removeSkin(skin); }}
                  >
                    <TrashIcon width={15} height={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
