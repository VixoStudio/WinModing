// Наборы визуалов мода Millida для сборок Minecraft.
// Логика и идея адаптированы из millida/launcher (GPL-3.0-only):
//   https://github.com/millida/launcher — src/lib/visualsPreset.ts, src/components/VisualsPicker.tsx
// Иллюстрации режимов (public/visuals/{pvp,crystals,anarchy}.webp) взяты из
//   public/mode-art/rigs/{PVP,LIFESTEAL,ANARCHY}.webp того же репозитория (GPL-3.0).
// Выбор хранится у каждой сборки. Перед первым для выбора запуском мост кладёт в папку сборки
// config/millida-preset.json = {"preset":"..."}; мод Millida читает файл один раз, удаляет его
// и применяет набор в игре. После этого файл не возвращается до нового выбора.
import { useEffect, useRef, useState } from 'react';

export const VISUALS_STORAGE_KEY = 'winmoding.visualsPreset.v1';
export const VISUALS_TARGET_KEY = 'winmoding.visualsTarget.v1';
export const VISUALS_MOD_FILE = 'config/millida-preset.json';

export const PRESET_ORDER = ['pvp189', 'crystals', 'anarchy'];

export const PRESET_META = {
  pvp189: {
    title: 'PvP 1.8.9',
    caption: 'Метки ударов, CPS, без качки',
    range: '1.8.9',
    rig: '/visuals/pvp.webp',
    w: 373,
    h: 400,
  },
  crystals: {
    title: 'Кристаллы',
    caption: 'Счёт тотемов, быстрые кристаллы',
    range: '1.19+',
    rig: '/visuals/crystals.webp',
    w: 304,
    h: 400,
  },
  anarchy: {
    title: 'Анархии и визуалы',
    caption: 'HUD цели, эффекты убийства',
    range: null,
    rig: '/visuals/anarchy.webp',
    w: 388,
    h: 400,
  },
};

export const isVisualsPreset = (v) => typeof v === 'string' && PRESET_ORDER.includes(v);
export const presetTitle = (p) => PRESET_META[p]?.title || '';
export const presetCaption = (p) => PRESET_META[p]?.caption || '';
export const presetRange = (p) => PRESET_META[p]?.range || null;

function versionParts(mc) {
  const value = String(mc || '');
  if (value === 'latest') return [Number.POSITIVE_INFINITY];
  if (!/^\d+(\.\d+)*$/.test(value)) return null;
  return value.split('.').map(Number);
}

function atLeast(mc, min) {
  const a = versionParts(mc);
  const b = versionParts(min);
  if (!a || !b) return null;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return true;
}

/** Подходит ли набор к версии игры. Неизвестная версия — не спорим с игроком. */
export function presetFits(preset, mcVersion) {
  if (preset === 'anarchy' || !mcVersion) return true;
  if (preset === 'pvp189') return mcVersion === '1.8.9';
  return atLeast(mcVersion, '1.19') !== false;
}

/** Версия, на которую логично переключиться, если набор не подходит; null — подходит. */
export function switchVersionFor(preset, mcVersion) {
  if (presetFits(preset, mcVersion)) return null;
  if (preset === 'pvp189') return '1.8.9';
  if (preset === 'crystals') return '1.21.11';
  return null;
}

export function readChoices(raw) {
  const out = {};
  try {
    const value = raw ? JSON.parse(raw) : null;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
    for (const [id, rec] of Object.entries(value)) {
      const preset = rec && typeof rec === 'object' ? rec.preset : null;
      if (id && isVisualsPreset(preset)) out[String(id)] = { preset, pending: !!rec.pending };
    }
  } catch { /* повреждённая запись — как будто выбора нет */ }
  return out;
}

function readStored() {
  try { return readChoices(localStorage.getItem(VISUALS_STORAGE_KEY)); } catch { return {}; }
}

let choices = readStored();
const choiceListeners = new Set();

function emitChoices() {
  for (const fn of [...choiceListeners]) {
    try { fn(); } catch { /* ignore */ }
  }
}

function saveChoices(next) {
  choices = next;
  try { localStorage.setItem(VISUALS_STORAGE_KEY, JSON.stringify(next)); } catch { /* localStorage может быть недоступен */ }
  emitChoices();
}

export const getVisualsChoices = () => choices;
export const chosenPresetFor = (instanceId) => (instanceId && choices[String(instanceId)]?.preset) || null;
export const isPresetPending = (instanceId) => !!(instanceId && choices[String(instanceId)]?.pending);

export function setVisualsPreset(instanceId, preset) {
  if (!instanceId || !isVisualsPreset(preset)) return;
  saveChoices({ ...choices, [String(instanceId)]: { preset, pending: true } });
}

export function resetVisualsPreset(instanceId) {
  if (!instanceId || !choices[String(instanceId)]) return;
  const next = { ...choices };
  delete next[String(instanceId)];
  saveChoices(next);
}

// ── Окно выбора (глобальное, открывается из любых настроек и со страницы сборки) ──
let picker = null; // { target: { instanceId, name, mcVersion }, offer: preset | null }
const pickerListeners = new Set();

function emitPicker() {
  for (const fn of [...pickerListeners]) {
    try { fn(); } catch { /* ignore */ }
  }
}

export function openVisualsPicker(target) {
  if (!target || !target.instanceId) return;
  picker = {
    target: {
      instanceId: String(target.instanceId),
      name: String(target.name || target.instanceId),
      mcVersion: target.mcVersion ? String(target.mcVersion) : null,
    },
    offer: null,
  };
  emitPicker();
}

export function closeVisualsPicker() {
  if (!picker) return;
  picker = null;
  emitPicker();
}

export function setVisualsOffer(offer) {
  if (!picker) return;
  picker = { ...picker, offer: isVisualsPreset(offer) ? offer : null };
  emitPicker();
}

/** Выбор плитки: подходит — сразу запоминаем; не подходит — показываем предложение. */
export function pickVisuals(target, preset) {
  if (!target || !isVisualsPreset(preset)) return;
  if (switchVersionFor(preset, target.mcVersion)) {
    picker = { target, offer: preset };
    emitPicker();
    return;
  }
  setVisualsPreset(target.instanceId, preset);
  closeVisualsPicker();
}

/** «Оставить и включить»: версия та же, набор всё равно запишется при запуске. */
export function keepVisuals(target, preset) {
  setVisualsPreset(target.instanceId, preset);
  closeVisualsPicker();
}

/** Заранее подгрузить риги в кэш, чтобы окно визуалов открывалось без мигания картинок. */
let visualsPreloaded = false;
export function preloadVisualsAssets() {
  if (visualsPreloaded || typeof window === 'undefined' || typeof Image === 'undefined') return;
  visualsPreloaded = true;
  for (const preset of PRESET_ORDER) {
    const src = PRESET_META[preset]?.rig;
    if (!src) continue;
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
    } catch { /* ignore */ }
  }
}

export function useVisualsChoices() {
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    choiceListeners.add(fn);
    // синхронизация между окнами/вкладками WebView и после записи файла мостом при запуске
    const onStorage = (e) => { if (!e.key || e.key === VISUALS_STORAGE_KEY) { choices = readStored(); fn(); } };
    const onBridgeChange = () => { choices = readStored(); fn(); };
    window.addEventListener('storage', onStorage);
    window.addEventListener('winmoding:visuals-changed', onBridgeChange);
    return () => {
      choiceListeners.delete(fn);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('winmoding:visuals-changed', onBridgeChange);
    };
  }, []);
  return choices;
}

export function useVisualsPickerState() {
  const [state, setState] = useState(picker);
  useEffect(() => {
    const fn = () => setState(picker);
    pickerListeners.add(fn);
    return () => pickerListeners.delete(fn);
  }, []);
  return state;
}

/** Общий хук для блока «Визуалы» в настройках: выбранная сборка + её набор. */
export function useVisualsTarget(instances = []) {
  const list = Array.isArray(instances) ? instances : [];
  const allChoices = useVisualsChoices();
  const [targetId, setTargetId] = useState(() => {
    try { return localStorage.getItem(VISUALS_TARGET_KEY) || ''; } catch { return ''; }
  });
  const target = list.find((i) => i.id === targetId) || list[0] || null;
  useEffect(() => {
    if (target && target.id !== targetId) setTargetId(target.id);
  }, [target?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const chooseTarget = (id) => {
    setTargetId(id);
    try { localStorage.setItem(VISUALS_TARGET_KEY, String(id)); } catch { /* ignore */ }
  };
  const chosen = target ? (allChoices[String(target.id)]?.preset || null) : null;
  const pending = target ? !!allChoices[String(target.id)]?.pending : false;
  const open = () => {
    if (target) openVisualsPicker({ instanceId: target.id, name: target.name, mcVersion: target.mcVersion });
  };
  const reset = () => { if (target) resetVisualsPreset(target.id); };
  return { instances: list, target, setTarget: chooseTarget, chosen, pending, open, reset };
}

/**
 * Официальный мод Millida (читает config/millida-preset.json и применяет визуалы).
 * Статус запрашивается у Rust (cdn.millida.net/mod/variants.json), установка скачивает
 * jar, проверяет SHA-256 и кладёт его в mods/ выбранной сборки.
 */
const MOD_CHANGE_EVENT = 'winmoding:millida-mod-changed';
function emitModChange(instanceId, status) {
  try {
    window.dispatchEvent(new CustomEvent(MOD_CHANGE_EVENT, { detail: { instanceId: String(instanceId), status } }));
  } catch { /* ignore */ }
}

export function useMillidaMod(instanceId, active = true) {
  const [state, setState] = useState({ loading: false, status: null, error: null, installing: false, errorKind: null });
  const stateRef = useRef(state);
  stateRef.current = state;
  const instRef = useRef(instanceId);
  instRef.current = instanceId;
  const genRef = useRef(0);

  async function fetchStatus() {
    const id = instanceId;
    if (!id || typeof window === 'undefined' || !window.api?.millidaMod) {
      setState({ loading: false, status: null, error: null, installing: false, errorKind: null });
      return null;
    }
    const gen = ++genRef.current;
    setState({ loading: true, status: null, error: null, installing: false, errorKind: null });
    try {
      const res = await window.api.millidaMod.status(id);
      if (gen !== genRef.current || instRef.current !== id) return null;
      if (!res?.ok) throw new Error(res?.error || 'Не удалось проверить мод Millida');
      setState({ loading: false, status: res, error: null, installing: false, errorKind: null });
      emitModChange(id, res);
      return res;
    } catch (e) {
      if (gen !== genRef.current || instRef.current !== id) return null;
      setState({ loading: false, status: null, error: String(e?.message || e), installing: false, errorKind: 'status' });
      return null;
    }
  }

  useEffect(() => {
    genRef.current += 1; // ответы для предыдущей сборки больше не применяем
    if (active && instanceId) fetchStatus();
    else setState({ loading: false, status: null, error: null, installing: false, errorKind: null });
  }, [instanceId, active]); // eslint-disable-line react-hooks/exhaustive-deps

  // Установка могла пройти в другом месте (например, в окне визуалов) — подхватываем статус.
  useEffect(() => {
    if (!instanceId || typeof window === 'undefined') return undefined;
    function onChanged(e) {
      const detail = e?.detail;
      if (!detail || String(detail.instanceId) !== String(instanceId) || !detail.status) return;
      if (instRef.current !== instanceId) return;
      genRef.current += 1;
      setState({ loading: false, status: detail.status, error: null, installing: false, errorKind: null });
    }
    window.addEventListener(MOD_CHANGE_EVENT, onChanged);
    return () => window.removeEventListener(MOD_CHANGE_EVENT, onChanged);
  }, [instanceId]);

  async function install() {
    const id = instanceId;
    if (!id || typeof window === 'undefined' || !window.api?.millidaMod) {
      throw new Error('Установка мода Millida недоступна');
    }
    const gen = ++genRef.current;
    setState((s) => ({ ...s, installing: true, error: null, errorKind: null }));
    try {
      const res = await window.api.millidaMod.install(id);
      if (!res?.ok) throw new Error(res?.error || 'Не удалось установить мод Millida');
      emitModChange(id, res);
      if (gen === genRef.current && instRef.current === id) {
        setState({ loading: false, status: res, error: null, installing: false, errorKind: null });
      }
      return res;
    } catch (e) {
      if (gen === genRef.current && instRef.current === id) {
        setState({ loading: false, status: null, error: String(e?.message || e), installing: false, errorKind: 'install' });
      }
      throw e;
    }
  }

  function retry() {
    if (stateRef.current.errorKind === 'install') return install().catch(() => null);
    return fetchStatus();
  }

  return { ...state, refresh: fetchStatus, install, retry };
}

/** Подпись кнопки установки/обновления мода: отдельно подсказывает, когда не хватает Fabric API. */
export function modInstallLabel(status) {
  if (!status) return 'Установить мод Millida';
  if (status.installed) {
    const needsFabricApi = status.fabricApi === false && (status.loader === 'fabric' || status.loader === 'quilt');
    return needsFabricApi ? 'Доустановить Fabric API' : 'Обновить мод Millida';
  }
  return 'Установить мод Millida';
}

/** Короткая строка состояния мода Millida для блока «Визуалы» в настройках. */
export function modStatusLine(mod) {
  if (!mod) return '';
  if (mod.installing) return 'Скачиваю и устанавливаю мод Millida…';
  if (mod.loading) return 'Проверяю мод Millida…';
  if (mod.error) {
    return mod.errorKind === 'install'
      ? `Ошибка установки мода Millida: ${mod.error}`
      : `Не удалось проверить мод Millida: ${mod.error}`;
  }
  // В настройках рядом уже стоит подпись «Мод Millida» — убираем её дубль из начала строки статуса.
  if (mod.status) return String(mod.status.reason || '').replace(/^Мод Millida\s+/i, '');
  return 'Статус не проверен';
}
