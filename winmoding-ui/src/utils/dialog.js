let state = null;
const listeners = new Set();
const emit = () => { for (const fn of listeners) { try { fn(state); } catch { /* ignore */ } } };

export function subscribeDialog(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function getDialogState() { return state; }

function open(cfg) {
  return new Promise((resolve) => {
    state = {
      ...cfg,
      resolve: (value) => {
        state = null;
        emit();
        resolve(value);
      },
    };
    emit();
  });
}

export const wmConfirm = (message, opts = {}) => open({
  kind: 'confirm',
  title: opts.title || 'Подтверждение',
  message: String(message),
  confirmLabel: opts.confirmLabel || (opts.danger ? 'Удалить' : 'Подтвердить'),
  cancelLabel: opts.cancelLabel || 'Отмена',
  danger: !!opts.danger,
});

export const wmAlert = (message, opts = {}) => open({
  kind: 'alert',
  title: opts.title || 'WinModing',
  message: String(message),
  confirmLabel: opts.confirmLabel || 'Понятно',
  single: true,
});

export const wmPrompt = (message, opts = {}) => open({
  kind: 'prompt',
  title: opts.title || 'WinModing',
  message: String(message),
  initialValue: opts.initialValue || '',
  placeholder: opts.placeholder || '',
  confirmLabel: opts.confirmLabel || 'ОК',
  cancelLabel: opts.cancelLabel || 'Отмена',
});
