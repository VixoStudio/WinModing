import { useEffect, useMemo, useState } from 'react';
import AccountFace from '../components/AccountFace.jsx';
import { PlusIcon, TrashIcon, CheckIcon, CloseIcon } from '../components/Icons.jsx';
import { wmConfirm } from '../utils/dialog.js';
import './accounts.css';

const TYPE_LABEL = { microsoft: 'Microsoft', ely: 'ely.by', offline: 'Оффлайн' };
const TYPE_HINT = {
  microsoft: 'Лицензионный аккаунт Minecraft. Скин и голова синхронизируются с Mojang.',
  ely: 'Аккаунт ely.by: вход по логину и паролю, скин и голова берутся с ely.by.',
  offline: 'Локальный аккаунт по нику. Подходит для одиночной игры и серверов без лицензии.',
};

export default function Accounts({ account, onAccountChange, onClose }) {
  const [accounts, setAccounts] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [msBusy, setMsBusy] = useState(false);
  const [msStatus, setMsStatus] = useState(null);
  const [elyLogin, setElyLogin] = useState('');
  const [elyPassword, setElyPassword] = useState('');
  const [elyBusy, setElyBusy] = useState(false);
  const [offlineName, setOfflineName] = useState('');
  const [offlineBusy, setOfflineBusy] = useState(false);

  async function load(preserveSelected = false) {
    const res = await window.api.auth.listAccounts().catch(() => ({ accounts: [] }));
    const list = res?.accounts || [];
    setAccounts(list);
    const act = res?.activeAccountId || (list.find((a) => a.isMain)?.id) || (list[0]?.id || null);
    setActiveId(act);
    setSelectedId((cur) => (preserveSelected && cur && list.some((a) => a.id === cur) ? cur : (list.find((a) => a.id === act)?.id || list[0]?.id || null)));
  }

  useEffect(() => {
    load();
    const off = window.api.auth.onStatus?.(setMsStatus);
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => { off?.(); window.removeEventListener('keydown', onKey); };
  }, []);

  const byType = useMemo(() => {
    const list = accounts || [];
    return {
      microsoft: list.filter((a) => a.type === 'microsoft'),
      ely: list.filter((a) => a.type === 'ely'),
      offline: list.filter((a) => a.type === 'offline'),
    };
  }, [accounts]);

  const selected = (accounts || []).find((a) => a.id === selectedId) || null;
  const clearMessages = () => { setError(null); setNotice(null); };

  async function switchTo(acc) {
    clearMessages();
    if (acc.id === activeId) return;
    setBusyId(acc.id);
    const res = await window.api.auth.switchAccount(acc.id).catch((e) => ({ ok: false, error: String(e) }));
    setBusyId(null);
    if (!res?.ok) { setError(res?.error || 'Не удалось переключить аккаунт'); return; }
    setActiveId(acc.id);
    onAccountChange?.(res.account);
    setNotice(`Активный аккаунт: ${acc.name}`);
  }

  async function remove(acc) {
    clearMessages();
    if (!(await wmConfirm(`Убрать аккаунт «${acc.name}» из лаунчера?`, { danger: true, confirmLabel: 'Убрать' }))) return;
    setBusyId(acc.id);
    const res = await window.api.auth.logout(acc.id).catch((e) => ({ ok: false, error: String(e) }));
    setBusyId(null);
    if (!res?.ok) { setError(res?.error || 'Не удалось удалить аккаунт'); return; }
    await load();
    const fresh = await window.api.auth.getAccount().catch(() => null);
    onAccountChange?.(fresh);
    setNotice('Аккаунт удалён.');
  }

  async function loginMicrosoft() {
    clearMessages();
    setMsBusy(true);
    const res = await window.api.auth.login().catch((e) => ({ ok: false, error: String(e) }));
    setMsBusy(false);
    setMsStatus(null);
    if (!res?.ok) { setError(res?.error || 'Не удалось войти через Microsoft'); return; }
    await load();
    setSelectedId(res.account?.id || null);
    onAccountChange?.(res.account);
    setNotice(`Добро пожаловать, ${res.account.name}`);
  }

  async function loginEly() {
    clearMessages();
    if (!elyLogin.trim() || !elyPassword) { setError('Введите логин и пароль ely.by'); return; }
    setElyBusy(true);
    const res = await window.api.auth.loginEly(elyLogin.trim(), elyPassword).catch((e) => ({ ok: false, error: String(e) }));
    setElyBusy(false);
    if (!res?.ok) { setError(res?.error || 'Не удалось войти в ely.by'); return; }
    setElyLogin(''); setElyPassword('');
    await load();
    setSelectedId(res.account?.id || null);
    onAccountChange?.(res.account);
    setNotice(`Аккаунт ely.by добавлен: ${res.account.name}`);
  }

  async function addOffline() {
    clearMessages();
    const nick = offlineName.trim();
    if (!nick) { setError('Введите ник'); return; }
    setOfflineBusy(true);
    const res = await window.api.auth.loginOffline(nick).catch((e) => ({ ok: false, error: String(e) }));
    setOfflineBusy(false);
    if (!res?.ok) { setError(res?.error || 'Не удалось добавить оффлайн-аккаунт'); return; }
    setOfflineName('');
    await load();
    setSelectedId(res.account?.id || null);
    onAccountChange?.(res.account);
    setNotice(`Оффлайн-аккаунт добавлен: ${res.account.name}`);
  }

  return (
    <div className="modal-overlay account-modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="account-modal account-modal-v2" role="dialog" aria-modal="true" aria-label="Аккаунты">
        <button className="account-modal-close" onClick={onClose} title="Закрыть" aria-label="Закрыть">
          <CloseIcon width={20} height={20} />
        </button>

        <div className="accounts-v2-head">
          <h2>Аккаунты</h2>
          <p>Выберите аккаунт в списке и настройте его ниже. Активный аккаунт используется для запуска игры и статистики.</p>
        </div>

        {error && <div className="error-text accounts-msg">{error}</div>}
        {notice && <div className="hint-text accounts-msg">{notice}</div>}

        <div className="accounts-v2-body">
          <section className="accounts-v2-list">
            <div className="accounts-v2-section-title">Список аккаунтов <span>{(accounts || []).length}</span></div>
            {accounts === null ? (
              <div className="hint-text">Загрузка…</div>
            ) : accounts.length === 0 ? (
              <div className="accounts-v2-empty">Пока нет ни одного аккаунта — добавьте ниже.</div>
            ) : (
              <div className="accounts-v2-rows">
                {accounts.map((acc) => {
                  const active = acc.id === activeId;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      className={`accounts-v2-row ${acc.id === selectedId ? 'selected' : ''} ${active ? 'active' : ''}`}
                      onClick={() => { setSelectedId(acc.id); if (acc.id !== activeId) switchTo(acc); }}
                    >
                      <span className="accounts-v2-face"><AccountFace account={acc} size={40} iconSize={18} /></span>
                      <span className="accounts-v2-row-main">
                        <span className="accounts-v2-nick">{acc.name}</span>
                        <span className="accounts-v2-sub">{TYPE_LABEL[acc.type] || acc.type}{active ? ' · активный' : ''}</span>
                      </span>
                      {active && <CheckIcon width={16} height={16} className="accounts-v2-check" />}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="accounts-v2-detail">
            <div className="accounts-v2-section-title">Настройки аккаунта</div>
            {selected ? (
              <>
                <div className="accounts-v2-detail-head">
                  <span className="accounts-v2-detail-face"><AccountFace account={selected} size={64} iconSize={24} /></span>
                  <div className="accounts-v2-detail-info">
                    <div className="accounts-v2-detail-name">{selected.name}</div>
                    <div className="accounts-v2-detail-meta">
                      <span className="accounts-v2-chip">{TYPE_LABEL[selected.type] || selected.type}</span>
                      {selected.uuid && <span className="accounts-v2-uuid">UUID: {selected.uuid}</span>}
                    </div>
                  </div>
                </div>
                <p className="accounts-v2-hint">{TYPE_HINT[selected.type] || ''}</p>
                <div className="accounts-v2-actions">
                  {selected.id === activeId ? (
                    <span className="accounts-v2-active-badge"><CheckIcon width={15} height={15} /> Активный</span>
                  ) : (
                    <button className="btn btn-primary" onClick={() => switchTo(selected)} disabled={busyId === selected.id}>
                      Войти этим аккаунтом
                    </button>
                  )}
                  <button className="btn accounts-v2-remove" onClick={() => remove(selected)} disabled={busyId === selected.id}>
                    <TrashIcon width={15} height={15} /> Удалить аккаунт
                  </button>
                </div>
              </>
            ) : (
              <div className="accounts-v2-empty">Выберите аккаунт из списка выше.</div>
            )}
          </section>
        </div>

        <div className="accounts-v2-add-title">Добавить аккаунт</div>
        <div className="accounts-v2-add-grid">
          <section className="accounts-v2-add">
            <div className="accounts-v2-add-name">Microsoft</div>
            <p className="accounts-v2-hint">{TYPE_HINT.microsoft}</p>
            <div className="accounts-v2-add-count">{byType.microsoft.length} шт.</div>
            <button className="btn btn-primary" onClick={loginMicrosoft} disabled={msBusy}>
              <PlusIcon width={15} height={15} /> {msBusy ? (msStatus || 'Ожидание входа…') : 'Добавить Microsoft'}
            </button>
          </section>

          <section className="accounts-v2-add">
            <div className="accounts-v2-add-name">ely.by</div>
            <p className="accounts-v2-hint">{TYPE_HINT.ely}</p>
            <div className="accounts-v2-form">
              <input value={elyLogin} placeholder="Логин или e-mail" onChange={(e) => setElyLogin(e.target.value)} />
              <input value={elyPassword} type="password" placeholder="Пароль" onChange={(e) => setElyPassword(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') loginEly(); }} />
              <button className="btn btn-primary" onClick={loginEly} disabled={elyBusy || !elyLogin.trim() || !elyPassword}>
                {elyBusy ? 'Вход…' : 'Добавить ely.by'}
              </button>
            </div>
          </section>

          <section className="accounts-v2-add">
            <div className="accounts-v2-add-name">Оффлайн</div>
            <p className="accounts-v2-hint">{TYPE_HINT.offline}</p>
            <div className="accounts-v2-form">
              <input value={offlineName} maxLength={16} placeholder="Ник (до 16 символов)" onChange={(e) => setOfflineName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addOffline(); }} />
              <button className="btn btn-primary" onClick={addOffline} disabled={offlineBusy || !offlineName.trim()}>
                {offlineBusy ? '…' : 'Добавить оффлайн'}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
