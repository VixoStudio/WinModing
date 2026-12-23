import { useState } from 'react';

// Добавление аккаунта: оффлайн (ник) или ely.by (логин и пароль).
export default function OfflineAddForm({ onAdded, onCancel }) {
  const [mode, setMode] = useState('offline');
  const [name, setName] = useState('');
  const [elyLogin, setElyLogin] = useState('');
  const [elyPassword, setElyPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function addOffline() {
    const typed = name.trim();
    if (!typed || busy) return;
    setBusy(true);
    setError(null);
    const res = await window.api.auth.loginOffline(typed);
    setBusy(false);
    if (res?.ok) { setName(''); onAdded?.(res.account); }
    else setError(res?.error || 'Не удалось добавить аккаунт');
  }

  async function addEly() {
    if (!elyLogin.trim() || !elyPassword || busy) return;
    setBusy(true);
    setError(null);
    const res = await window.api.auth.loginEly(elyLogin.trim(), elyPassword);
    setBusy(false);
    if (res?.ok) { setElyLogin(''); setElyPassword(''); onAdded?.(res.account); }
    else setError(res?.error || 'Не удалось войти в ely.by');
  }

  return (
    <div className="offline-add" style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'stretch' }}>
      <div className="pill-tabs" style={{ marginBottom: 2 }}>
        <button type="button" className={`pill-tab ${mode === 'offline' ? 'active' : ''}`} onClick={() => { setMode('offline'); setError(null); }}>Оффлайн</button>
        <button type="button" className={`pill-tab ${mode === 'ely' ? 'active' : ''}`} onClick={() => { setMode('ely'); setError(null); }}>ely.by</button>
      </div>

      {mode === 'offline' ? (
        <div className="offline-add-block">
          <div className="settings-row-label" style={{ fontSize: 13 }}>Оффлайн-аккаунт</div>
          <div className="hint-text">Любой ник до 16 символов. Голова игрока подтянется по нику.</div>
          <div className="account-switcher-add-form" style={{ marginTop: 6 }}>
            <input
              value={name}
              maxLength={16}
              placeholder="Ник"
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addOffline(); }}
            />
            <button className="btn btn-primary" onClick={addOffline} disabled={busy || !name.trim()}>
              {busy ? '…' : 'Добавить'}
            </button>
          </div>
        </div>
      ) : (
        <div className="offline-add-block">
          <div className="settings-row-label" style={{ fontSize: 13 }}>Аккаунт ely.by</div>
          <div className="hint-text">Войдите по логину и паролю ely.by — скин и голова подтянутся с ely.by.</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
            <input
              value={elyLogin}
              placeholder="Логин или e-mail"
              autoFocus
              onChange={(e) => setElyLogin(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addEly(); }}
            />
            <input
              value={elyPassword}
              type="password"
              placeholder="Пароль"
              onChange={(e) => setElyPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addEly(); }}
            />
            <button className="btn btn-primary" onClick={addEly} disabled={busy || !elyLogin.trim() || !elyPassword}>
              {busy ? 'Вход…' : 'Войти в ely.by'}
            </button>
          </div>
        </div>
      )}

      {error && <div className="error-text" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{error}</div>}
      {onCancel && <button className="btn" onClick={onCancel}>Назад</button>}
    </div>
  );
}
