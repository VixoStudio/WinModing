import { useEffect, useRef, useState } from 'react';
import { getDialogState, subscribeDialog } from '../utils/dialog.js';
import './dialog.css';

export default function DialogHost() {
  const [dialog, setDialog] = useState(getDialogState());
  const [value, setValue] = useState('');
  const inputRef = useRef(null);
  const confirmRef = useRef(null);
  const cancelRef = useRef(null);

  useEffect(() => {
    setDialog(getDialogState());
    return subscribeDialog((next) => {
      setDialog(next);
      if (next?.kind === 'prompt') setValue(next.initialValue || '');
    });
  }, []);

  useEffect(() => {
    if (!dialog) return undefined;
    const t = window.setTimeout(() => {
      if (dialog.kind === 'prompt') inputRef.current?.focus();
      // Destructive confirmations start on "Отмена": a stray Enter must not delete anything.
      else if (dialog.danger && cancelRef.current) cancelRef.current?.focus();
      else confirmRef.current?.focus();
    }, 30);
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
      else if (e.key === 'Enter' && !e.shiftKey) {
        if (e.target?.tagName === 'TEXTAREA') return;
        // In a danger dialog Enter only works when the user has deliberately
        // moved focus to the confirm button — never blindly from the dialog body.
        if (dialog.danger && document.activeElement !== confirmRef.current) return;
        e.preventDefault(); e.stopPropagation(); confirm();
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => { window.clearTimeout(t); window.removeEventListener('keydown', onKey, true); };
  }, [dialog]);

  if (!dialog) return null;

  function confirm() {
    if (dialog.kind === 'prompt') dialog.resolve(value);
    else dialog.resolve(true);
  }
  function cancel() {
    if (dialog.kind === 'prompt') dialog.resolve(null);
    else dialog.resolve(false);
  }

  return (
    <div className="wm-dialog-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) cancel(); }}>
      <div className={`wm-dialog ${dialog.danger ? 'danger' : ''}`} role="dialog" aria-modal="true" aria-label={dialog.title}>
        <div className="wm-dialog-title">{dialog.title}</div>
        {dialog.message && <div className="wm-dialog-message">{dialog.message}</div>}
        {dialog.kind === 'prompt' && (
          <input
            ref={inputRef}
            className="wm-dialog-input"
            value={value}
            placeholder={dialog.placeholder}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
        <div className="wm-dialog-actions">
          {!dialog.single && (
            <button ref={cancelRef} type="button" className="btn wm-dialog-cancel" onClick={cancel}>{dialog.cancelLabel}</button>
          )}
          <button
            ref={confirmRef}
            type="button"
            className={`btn btn-primary wm-dialog-confirm ${dialog.danger ? 'danger' : ''}`}
            onClick={confirm}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
