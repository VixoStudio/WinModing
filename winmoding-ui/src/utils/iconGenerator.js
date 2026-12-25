// Icon generator restored from old WinModing / AstralRinth:
// a gradient background + a Minecraft-style symbol baked into a 256×256 rounded PNG.

export const backgroundOptions = [
  { id: 'rose', top: '#D62E63', bottom: '#F95C62', name: 'Розовый' },
  { id: 'orange', top: '#FF8D29', bottom: '#FFB452', name: 'Оранжевый' },
  { id: 'yellow', top: '#FFC629', bottom: '#FFEE53', name: 'Жёлтый' },
  { id: 'lime', top: '#6FDA1D', bottom: '#CBFF50', name: 'Лаймовый' },
  { id: 'green', top: '#0B9F21', bottom: '#4FD24B', name: 'Зелёный' },
  { id: 'purple', top: '#4739FF', bottom: '#6670FF', name: 'Фиолетовый' },
  { id: 'blue', top: '#227EFF', bottom: '#5EC1FF', name: 'Синий' },
  { id: 'lavender', top: '#C056FD', bottom: '#B889FF', name: 'Лавандовый' },
  { id: 'pink', top: '#F640C0', bottom: '#FF7BF1', name: 'Розовый яркий' },
  { id: 'light_gray', top: '#AEAEAE', bottom: '#D9D9D9', name: 'Светло-серый' },
  { id: 'gray', top: '#373C4C', bottom: '#4C4F58', name: 'Серый' },
  { id: 'dark_gray', top: '#1B1D29', bottom: '#252731', name: 'Тёмно-серый' },
];

const SYMBOLS = [
  ['fabric', 'loader', 'Fabric'],
  ['forge', 'loader', 'Forge'],
  ['neoforge', 'loader', 'NeoForge'],
  ['quilt', 'loader', 'Quilt'],
  ['poke-ball', 'modded', 'Покебол'],
  ['orb', 'modded', 'Сфера'],
  ['cooking-pot', 'modded', 'Кастрюля'],
  ['skillet', 'modded', 'Сковорода'],
  ['globe', 'modded', 'Глобус'],
  ['pancakes', 'modded', 'Блины'],
  ['backpack', 'modded', 'Рюкзак'],
  ['couch', 'modded', 'Диван'],
  ['tiny-potato', 'modded', 'Картошка'],
  ['blue-shark', 'modded', 'Синяя акула'],
  ['brown-bear', 'modded', 'Бурый медведь'],
  ['moobloom', 'modded', 'Муму'],
  ['wrench', 'modded', 'Гаечный ключ'],
  ['cogwheel', 'modded', 'Шестерёнка'],
  ['engine', 'modded', 'Двигатель'],
  ['tire', 'modded', 'Шина'],
  ['oxygen-distributor', 'modded', 'Кислородный блок'],
  ['space-helmet', 'modded', 'Космический шлем'],
  ['gizmo', 'modded', 'Гизмо'],
  ['terminal', 'modded', 'Терминал'],
  ['grass-block', 'vanilla', 'Блок травы'],
  ['crafting-table', 'vanilla', 'Верстак'],
  ['furnace', 'vanilla', 'Печь'],
  ['chest', 'vanilla', 'Сундук'],
  ['bookshelf', 'vanilla', 'Книжная полка'],
  ['redstone-block', 'vanilla', 'Блок редстоуна'],
  ['sticky-piston', 'vanilla', 'Липкий поршень'],
  ['slime-block', 'vanilla', 'Блок слизи'],
  ['cake', 'vanilla', 'Торт'],
  ['campfire', 'vanilla', 'Костёр'],
  ['pickaxe', 'vanilla', 'Кирка'],
  ['sword', 'vanilla', 'Меч'],
  ['zombie', 'vanilla', 'Зомби'],
  ['creeper', 'vanilla', 'Крипер'],
  ['skeleton', 'vanilla', 'Скелет'],
  ['ender-dragon', 'vanilla', 'Дракон Края'],
  ['ender-chest', 'vanilla', 'Эндер-сундук'],
  ['sculk-sensor', 'vanilla', 'Скалк-датчик'],
  ['beacon', 'vanilla', 'Маяк'],
  ['enchanting-table', 'vanilla', 'Стол зачарований'],
  ['lantern', 'vanilla', 'Фонарь'],
  ['tnt', 'vanilla', 'ТНТ'],
  ['command-block', 'vanilla', 'Командный блок'],
];

export const symbolOptions = SYMBOLS.map(([id, category, name]) => ({
  id,
  category,
  name,
  src: `/instance-icons/${id}.png`,
}));

export const vanillaSymbolStartIndex = symbolOptions.findIndex((item) => item.category === 'vanilla');
export const DEFAULT_ICON_CONFIG = { backgroundId: 'purple', symbolId: 'grass-block' };

export function findBackground(id) {
  return backgroundOptions.find((item) => item.id === id) || backgroundOptions[0];
}

export function findSymbol(id) {
  return symbolOptions.find((item) => item.id === id) || symbolOptions.find((item) => item.id === 'grass-block') || symbolOptions[0];
}

export function backgroundCss(option) {
  if (!option) return 'none';
  return `linear-gradient(to bottom, ${option.top}, ${option.bottom})`;
}

export function randomIconPair() {
  const background = backgroundOptions[Math.floor(Math.random() * backgroundOptions.length)];
  const pool = symbolOptions.filter((item) => item.category !== 'loader');
  const symbol = pool[Math.floor(Math.random() * pool.length)];
  return { backgroundId: background.id, symbolId: symbol.id };
}

const RECENTS_KEY = 'winmoding.icon-recents';

export function loadRecentIconConfigs() {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item) => item && typeof item === 'object' && item.background && item.symbol)
      .slice(0, 8);
  } catch {
    return [];
  }
}

export function pushRecentIconConfig(config) {
  if (!config?.backgroundId || !config?.symbolId) return loadRecentIconConfigs();
  const item = { background: config.backgroundId, symbol: config.symbolId };
  const next = [
    item,
    ...loadRecentIconConfigs().filter((entry) => entry.background !== item.background || entry.symbol !== item.symbol),
  ].slice(0, 8);
  try { localStorage.setItem(RECENTS_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const imageCache = new Map();
function loadSymbolImage(src) {
  if (imageCache.has(src)) return imageCache.get(src);
  const pending = new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`icon symbol failed to load: ${src}`));
    image.src = src;
  });
  imageCache.set(src, pending);
  pending.catch(() => imageCache.delete(src));
  return pending;
}

/** Draws a 256×256 rounded gradient icon with the chosen symbol and returns a PNG data URL. */
export async function bakeIconPng(config) {
  const background = findBackground(config?.backgroundId);
  const symbol = findSymbol(config?.symbolId);
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2d is unavailable');
  ctx.clearRect(0, 0, size, size);
  roundRect(ctx, 0, 0, size, size, size * 0.18);
  ctx.clip();
  const gradient = ctx.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, background.top);
  gradient.addColorStop(1, background.bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  try {
    const image = await loadSymbolImage(symbol.src);
    const pad = size * 0.08;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, pad, pad, size - pad * 2, size - pad * 2);
  } catch {
    /* keep gradient-only icon if the symbol did not load */
  }
  return canvas.toDataURL('image/png');
}

/** Small synchronous preview URL for UI lists (CSS gradient + symbol image, no canvas needed). */
export function previewUrls(config) {
  const background = findBackground(config?.backgroundId);
  const symbol = findSymbol(config?.symbolId);
  return { backgroundCss: backgroundCss(background), symbolSrc: symbol.src, background, symbol };
}
