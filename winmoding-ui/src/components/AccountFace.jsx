// Голова игрока: настоящий скин-лицо аккаунта (Microsoft / ely.by / оффлайн по нику),
// а если лицо ещё не получено — один из стандартных персонажей Minecraft.
import { useEffect, useState } from 'react';
import SkinFace from './SkinFace.jsx';
import { UserIcon } from './Icons.jsx';

// Стандартные персонажи Minecraft (из поставки лаунчера): голова есть всегда,
// даже когда лицо с сервера ещё не пришло.
const DEFAULT_SKINS = Object.values(import.meta.glob('../../electron/assets/default-skins/*.png', { eager: true, query: '?url', import: 'default' }));
// Standalone friendly face used when the account's own skin is unwanted (Settings -> Interface -> Avatar).
const PLAIN_AVATAR = Object.values(import.meta.glob('../../electron/assets/default-skins/alex.png', { eager: true, query: '?url', import: 'default' }))[0] || null;
const defaultSkinForName = (name) => {
  if (!DEFAULT_SKINS.length) return null;
  let h = 0;
  for (let i = 0; i < String(name || '').length; i += 1) h = (h * 31 + String(name).charCodeAt(i)) >>> 0;
  return DEFAULT_SKINS[h % DEFAULT_SKINS.length];
};

const headCache = new Map(); // ключ аккаунта -> { url, head } | null
const keyOf = (account) => String(account?.uuid || account?.name || '').toLowerCase();
const cachedHead = (account) => (account ? headCache.get(keyOf(account)) || null : null);

async function loadHead(account) {
  const key = keyOf(account);
  if (!key) return null;
  // A skin explicitly applied to this (offline / ely) account wins over the network head.
  try {
    const worn = await window.api.skins.worn?.(account);
    if (worn?.dataUrl) return { url: worn.dataUrl, head: false, worn: true };
  } catch { /* ignore */ }
  if (headCache.has(key)) return headCache.get(key);
  let url = '';
  try { url = await window.api.auth.face(account.name, account.uuid || null); } catch { /* offline */ }
  if (url) {
    const value = { url, head: true };
    headCache.set(key, value);
    return value;
  }
  let skinUrl = null;
  try {
    const list = (await window.api.skins.list()) || [];
    skinUrl = list.find((s) => s.dataUrl)?.dataUrl || null;
  } catch { /* no library yet */ }
  skinUrl = skinUrl || defaultSkinForName(account.name) || null;
  const value = skinUrl ? { url: skinUrl, head: false } : null;
  headCache.set(key, value);
  return value;
}

export function useAccountHead(account) {
  const [head, setHead] = useState(() => cachedHead(account));
  useEffect(() => {
    let alive = true;
    setHead(cachedHead(account));
    if (!account) return undefined;
    const reload = () => { if (alive) loadHead(account).then((value) => { if (alive) setHead(value); }); };
    reload();
    window.addEventListener('winmoding:wornskin-changed', reload);
    return () => { alive = false; window.removeEventListener('winmoding:wornskin-changed', reload); };
  }, [account?.id, account?.name, account?.uuid]);
  return head;
}

export function useAccountSkinUrl(account) {
  return useAccountHead(account)?.url || null;
}

export default function AccountFace({ account, size = 40, iconSize = 20, plain = false }) {
  const head = useAccountHead(account);
  if (plain && PLAIN_AVATAR) return <SkinFace src={PLAIN_AVATAR} size={size} />;
  if (!head?.url) return <UserIcon width={iconSize} height={iconSize} />;
  if (head.head) {
    return (
      <img
        src={head.url}
        alt=""
        draggable={false}
        style={{ width: size, height: size, display: 'block', imageRendering: 'pixelated', objectFit: 'cover', borderRadius: Math.max(3, Math.round(size * 0.14)) }}
      />
    );
  }
  return <SkinFace src={head.url} size={size} />;
}
