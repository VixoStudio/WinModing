import { useEffect, useState } from 'react';
import FolderIconEditor from './FolderIconEditor.jsx';

export default function FolderSettingsModal({ folder, onClose, onUpdated }) {
  const [busy, setBusy] = useState(false);
  const close = busy ? undefined : onClose;

  useEffect(() => {
    if (busy) return undefined;
    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  return (
    <div className="modal-overlay" onClick={close}>
      <div className="modal" role="dialog" aria-label="Настройки папки" onClick={(e) => e.stopPropagation()}>
        <h2>Настройки папки</h2>
        <p className="settings-block-hint">{folder.name}</p>
        <FolderIconEditor folder={folder} onChange={onUpdated} busy={busy} setBusy={setBusy} />
        <div className="modal-actions">
          <button className="btn" onClick={close} disabled={busy}>Закрыть</button>
        </div>
      </div>
    </div>
  );
}
