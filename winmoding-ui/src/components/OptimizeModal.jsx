import { useEffect, useMemo, useState } from 'react';
import { CloseIcon, CheckIcon } from './Icons.jsx';
import { installOptimizationMods, optimizationListFor } from '../utils/optimize.js';
import './ModPresetsModal.css';

const STATUS_LABEL = {
  wait: 'В очереди',
  search: 'Ищу версию…',
  install: 'Устанавливаю…',
  done: 'Установлено',
  have: 'Уже установлен',
  none: 'Нет версии для этой игры',
  error: 'Ошибка',
};

export default function OptimizeModal({ instance, onClose, onInstalled }) {
  const items = useMemo(() => optimizationListFor(instance.loader), [instance.loader]);
  const [selected, setSelected] = useState(() => new Set(items.filter((m) => m.on).map((m) => m.id)));
  const [status, setStatus] = useState({}); // id -> { state, text }
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape' && !running) onClose(); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [running, onClose]);

  function toggle(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  const setState = (id, state, text) => setStatus((prev) => ({ ...prev, [id]: { state, text } }));

  async function install() {
    setRunning(true);
    setFinished(false);
    const result = await installOptimizationMods(instance, { selectedIds: selected, onState: setState });
    setRunning(false);
    setFinished(true);
    if (result.anyInstalled) onInstalled?.();
  }

  const chosen = items.filter((m) => selected.has(m.id)).length;

  return (
    <div className="modal-overlay" onClick={() => { if (!running) onClose(); }}>
      <div className="modal preset-mod-dialog" role="dialog" aria-modal="true" aria-labelledby="optimize-title" onClick={(e) => e.stopPropagation()}>
        <div className="schem-detail-header">
          <h2 id="optimize-title">Оптимизация</h2>
          <button className="icon-btn" aria-label="Закрыть" onClick={onClose} disabled={running}><CloseIcon /></button>
        </div>
        <p className="settings-block-hint">
          Проверенные моды для FPS под {instance.loader} {instance.mcVersion}. Лаунчер найдёт на Modrinth подходящие версии
          и установит нужные зависимости; то, что уже стоит, пропустится.
        </p>

        <div className="preset-mod-list">
          {items.map((m) => {
            const st = status[m.id];
            return (
              <label className={`opt-row ${st ? `opt-${st.state}` : ''}`} key={m.id}>
                <input
                  type="checkbox"
                  className="switch small"
                  checked={selected.has(m.id)}
                  disabled={running}
                  onChange={() => toggle(m.id)}
                />
                <div className="opt-row-text">
                  <div className="opt-row-name">{m.name}</div>
                  <div className="opt-row-desc">{m.desc}</div>
                </div>
                {st && (
                  <span className="opt-row-status">
                    {st.state === 'done' && <CheckIcon width={13} height={13} />}
                    {STATUS_LABEL[st.state]}{st.text && st.state !== 'search' ? ` · ${st.text}` : ''}
                  </span>
                )}
              </label>
            );
          })}
        </div>

        <div className="modal-actions">
          <button className="btn" onClick={onClose} disabled={running}>{finished ? 'Готово' : 'Отмена'}</button>
          <button className="btn btn-primary" onClick={install} disabled={running || chosen === 0}>
            {running ? 'Установка…' : `Установить (${chosen})`}
          </button>
        </div>
      </div>
    </div>
  );
}
