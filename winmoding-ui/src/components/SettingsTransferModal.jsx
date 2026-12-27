// Перенос всех настроек игры (options.txt) между профилями, выгрузка и загрузка файла.
// Работает с любой версией Minecraft: параметры не фильтруются по версии/загрузчику,
// незнакомые и модовые ключи (включая бинды модов) сохраняются как есть.
import { useEffect, useState } from 'react';
import { CloseIcon, SwapIcon, DownloadCloudIcon, UploadIcon } from './Icons.jsx';
import './settings-transfer.css';

const shortVal = (v) => {
  if (v == null || v === '') return '—';
  const s = String(v).trim();
  if (/^[-+]?[0-9]*\.?[0-9]+([eE][-+]?[0-9]+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) return String(Math.round(n * 1000) / 1000);
  }
  return s;
};

function SummaryChips({ summary }) {
  if (!summary || !summary.total) return null;
  return (
    <div className="st-chips">
      <span className="st-chip">Параметров <b>{summary.total}</b></span>
      <span className="st-chip">Биндов <b>{summary.keybinds}</b></span>
      <span className="st-chip">Музыка <b>{shortVal(summary.music)}</b></span>
      <span className="st-chip">Чувствительность <b>{shortVal(summary.sensitivity)}</b></span>
      <span className="st-chip">FOV <b>{shortVal(summary.fov)}</b></span>
    </div>
  );
}

export default function SettingsTransferModal({ instance, onClose, onApplied }) {
  const [list, setList] = useState([]);
  const [statuses, setStatuses] = useState({});
  const [sourceId, setSourceId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null); // 'transfer' | 'export' | 'import'
  const [msg, setMsg] = useState(null); // { ok, text }

  async function loadAll(preferredSourceId) {
    try {
      const raw = (await window.api.instances.list()) || [];
      const all = raw.some((i) => i.id === instance.id) ? raw : [instance, ...raw];
      const st = {};
      await Promise.all(all.map(async (i) => {
        const r = await window.api.gameOptions.status(i.id).catch(() => null);
        st[i.id] = r && r.ok ? r : { ok: false, hasFile: false, summary: { total: 0, keybinds: 0 }, carryover: 0 };
      }));
      setList(all);
      setStatuses(st);
      setSourceId((prev) => {
        const want = preferredSourceId || prev;
        if (want && all.some((i) => i.id === want)) return want;
        const otherWithFile = all.find((i) => i.id !== instance.id && st[i.id]?.hasFile);
        const other = all.find((i) => i.id !== instance.id);
        const self = all.find((i) => i.id === instance.id);
        return (otherWithFile || other || self || all[0])?.id || '';
      });
    } catch (e) {
      setMsg({ ok: false, text: String((e && e.message) || e || 'Не удалось прочитать список профилей.') });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance.id]);

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape' && !busy) { e.preventDefault(); onClose?.(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const source = list.find((i) => i.id === sourceId) || null;
  const sourceStatus = statuses[sourceId] || null;
  const targetStatus = statuses[instance.id] || null;
  const busyNow = !!busy;

  async function doTransfer() {
    if (!sourceId || sourceId === instance.id || busyNow) return;
    setBusy('transfer'); setMsg(null);
    try {
      const r = await window.api.gameOptions.transfer(sourceId, instance.id);
      if (!r?.ok) { setMsg({ ok: false, text: r?.error || 'Не удалось перенести настройки.' }); return; }
      const what = (r.changed || r.added)
        ? `обновлено параметров: ${r.changed}, добавлено новых: ${r.added}`
        : 'настройки уже совпадали';
      const kb = r.summary ? `, биндов: ${r.summary.keybinds}` : '';
      const backup = r.backup
        ? ' Прежний options.txt сохранён как options.txt.winmoding-bak.'
        : (r.created ? ' Файл options.txt создан в целевой сборке.' : '');
      setMsg({ ok: true, text: `Готово: ${what} (всего параметров: ${r.total}${kb}).${backup} Запустите игру, чтобы увидеть изменения.` });
      await loadAll(sourceId);
      onApplied?.();
    } catch (e) {
      setMsg({ ok: false, text: String((e && e.message) || e || 'Не удалось перенести настройки.') });
    } finally {
      setBusy(null);
    }
  }

  async function doExport() {
    if (!sourceId || busyNow) return;
    setBusy('export'); setMsg(null);
    try {
      const r = await window.api.gameOptions.exportFile(sourceId);
      if (r?.canceled) return;
      if (!r?.ok) { setMsg({ ok: false, text: r?.error || 'Не удалось выгрузить настройки в файл.' }); return; }
      setMsg({ ok: true, text: `Готово: настройки профиля «${source?.name || sourceId}» выгружены в файл: ${r.path} (параметров: ${r.total}).` });
    } catch (e) {
      setMsg({ ok: false, text: String((e && e.message) || e || 'Не удалось выгрузить настройки в файл.') });
    } finally {
      setBusy(null);
    }
  }

  async function doImport() {
    if (busyNow) return;
    setBusy('import'); setMsg(null);
    try {
      const r = await window.api.gameOptions.importFile(instance.id);
      if (r?.canceled) return;
      if (!r?.ok) { setMsg({ ok: false, text: r?.error || 'Не удалось загрузить настройки из файла.' }); return; }
      const what = (r.changed || r.added)
        ? `обновлено параметров: ${r.changed}, добавлено новых: ${r.added}`
        : 'настройки уже совпадали';
      const fromFile = r.sourcePath ? ` из файла ${r.sourcePath}` : '';
      const backup = r.backup
        ? ' Прежний options.txt сохранён как options.txt.winmoding-bak.'
        : (r.created ? ' Файл options.txt создан в целевой сборке.' : '');
      setMsg({ ok: true, text: `Готово: настройки загружены${fromFile} — ${what} (всего параметров: ${r.total}).${backup} Запустите игру, чтобы увидеть изменения.` });
      await loadAll(sourceId);
      onApplied?.();
    } catch (e) {
      setMsg({ ok: false, text: String((e && e.message) || e || 'Не удалось загрузить настройки из файла.') });
    } finally {
      setBusy(null);
    }
  }

  const sameSource = sourceId === instance.id;

  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !busyNow) onClose?.(); }}>
      <div
        className="modal st-dialog"
        role="dialog" aria-modal="true" aria-labelledby="st-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="st-head">
          <div>
            <h2 id="st-title">Перенос настроек игры</h2>
            <p className="st-sub">
              Все параметры <code>options.txt</code>: клавиши и бинды (включая модовые), музыка и звук, чувствительность мыши,
              FOV, язык, графика и остальное. Работает с любой версией Minecraft и любым загрузчиком.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={busyNow} title="Закрыть (Esc)" aria-label="Закрыть">
            <CloseIcon />
          </button>
        </div>

        <div className="st-card">
          <div className="st-card-title">Куда переносим</div>
          <div className="st-name">{instance.name} <span className="st-badge">{instance.loader !== 'vanilla' ? `${instance.loader} ${instance.mcVersion}` : `Vanilla ${instance.mcVersion}`}</span></div>
          {loading ? (
            <div className="st-meta">Проверяю настройки профилей…</div>
          ) : targetStatus?.hasFile ? (
            <>
              <SummaryChips summary={targetStatus.summary} />
              {targetStatus.carryover > 0 && (
                <div className="st-meta" style={{ marginTop: 8 }}>
                  Сохранённых «ожидающих» параметров (возвращаются перед запуском): {targetStatus.carryover}.
                </div>
              )}
            </>
          ) : (
            <div className="st-meta">
              У этой сборки ещё нет файла <code>options.txt</code> — он появится после переноса или первого запуска и выхода из игры.
            </div>
          )}
        </div>

        <div className="st-field">
          <label htmlFor="st-source">Профиль-источник (для переноса и выгрузки)</label>
          <select
            id="st-source" className="st-select"
            value={sourceId}
            disabled={loading || busyNow}
            onChange={(e) => { setSourceId(e.target.value); setMsg(null); }}
          >
            {list.map((i) => {
              const st = statuses[i.id];
              const meta = `${i.name} · ${i.mcVersion || '—'}${i.loader && i.loader !== 'vanilla' ? ' · ' + i.loader : ''}${i.id === instance.id ? ' (эта сборка)' : ''}${st && !st.hasFile ? ' — нет options.txt' : ''}`;
              return <option key={i.id} value={i.id}>{meta}</option>;
            })}
          </select>
          {!loading && source && (
            sourceStatus?.hasFile ? (
              <SummaryChips summary={sourceStatus.summary} />
            ) : (
              <div className="st-meta" style={{ marginTop: 6 }}>
                У профиля «{source.name}» ещё нет <code>options.txt</code> — запустите его один раз и выйдите из игры.
              </div>
            )
          )}
        </div>

        <div className="st-actions">
          <button
            type="button" className="btn btn-primary"
            disabled={busyNow || loading || sameSource || !sourceStatus?.hasFile}
            onClick={doTransfer}
          >
            <SwapIcon width={16} height={16} />
            {busy === 'transfer' ? 'Переношу…' : `Перенести все настройки в «${instance.name}»`}
          </button>
        </div>
        {sameSource && !loading && list.length > 1 && (
          <div className="st-meta" style={{ marginTop: 6 }}>
            Чтобы перенести настройки, выберите другой профиль-источник. Эти же настройки можно выгрузить в файл и загрузить в другую сборку.
          </div>
        )}

        <div className="st-section">
          <div className="st-card-title">Файл настроек</div>
          <div className="st-meta">
            Выгрузите настройки выбранного профиля в файл <code>.json</code> и загрузите его в любую сборку — даже на другой версии Minecraft.
            При загрузке можно выбрать также обычный <code>options.txt</code>.
          </div>
          <div className="st-actions">
            <button type="button" className="btn" disabled={busyNow || loading || !sourceStatus?.hasFile} onClick={doExport}>
              <DownloadCloudIcon width={16} height={16} />
              {busy === 'export' ? 'Выгружаю…' : 'Выгрузить в файл…'}
            </button>
            <button type="button" className="btn" disabled={busyNow || loading} onClick={doImport}>
              <UploadIcon width={16} height={16} />
              {busy === 'import' ? 'Загружаю…' : 'Загрузить из файла…'}
            </button>
          </div>
        </div>

        {msg && (
          <div className={msg.ok ? 'st-result' : 'st-result is-error'} role="status">
            {msg.text}
          </div>
        )}

        <div className="st-note">
          Перед переносом закройте игру в целевой сборке. Если в настройках есть бинды модов, которых в целевой сборке пока нет,
          они остаются в <code>options.txt</code> и в служебной копии WinModing: перед каждым запуском недостающие параметры
          возвращаются, поэтому бинд дождётся установки мода. Незнакомые параметры других версий сохраняются как есть;
          параметры, которых нет в источнике, в целевой сборке остаются без изменений. Служебный номер версии файла
          <code>version</code> не переносится — у каждой версии Minecraft он свой.
        </div>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busyNow}>Закрыть</button>
        </div>
      </div>
    </div>
  );
}
