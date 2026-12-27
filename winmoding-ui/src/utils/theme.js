// Appearance: ready-made themes, a custom accent colour, glass transparency/blur, an own background picture and density.
// Everything ends up as CSS variables / data-* attributes on <html> (the stylesheets read them: see appearance.css).
import { ACCENT_PRESETS } from './accent.js';

export const THEMES = [
  {
    id: 'winmoding', name: 'WinModing', desc: 'Тёмно-зелёная', suggestAccent: 'green', flat: false, preview: { bg: '#0d1a12', panel: '#142e1e', bar: '#3a6b4c' },
  },
  {
    id: 'minimal', name: 'Минимализм', desc: 'Плоский, без стекла', suggestAccent: 'green', flat: true, preview: { bg: '#0E0E10', panel: '#1B1B1F', bar: '#34343B' },
  },
  {
    id: 'light', name: 'Светлая', desc: 'Светлый интерфейс', suggestAccent: 'green', flat: false, preview: { bg: '#eaf4ee', panel: '#FFFFFF', bar: '#c3d9cb' },
  },
  {
    id: 'amoled', name: 'AMOLED', desc: 'Чисто чёрный фон', suggestAccent: 'green', flat: false, preview: { bg: '#000000', panel: '#101012', bar: '#2A2A2E' },
  },
  {
    id: 'midnight', name: 'Тёмно-синяя', desc: 'Ночная синева', suggestAccent: 'sky', flat: false, preview: { bg: '#060B18', panel: '#101A33', bar: '#2A4170' },
  },
];

export const DEFAULT_APPEARANCE = {
  theme: 'winmoding', accentColor: 'green', accentCustom: '#2fa86b', uiMode: 'old', avatarMode: 'skin', interfaceStyle: 'liquid', glassOpacity: 50, glassBlur: 50, bgFile: null, bgDim: 50, bgBlur: 0, homeScene: true, homeSceneFile: null, uiScale: 100, density: 'normal',
};

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (rgb) => `#${rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
const isHex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const clamp = (v, lo, hi, fallback) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : fallback);

// The three tones the stylesheet is built on (see accent.js), or null for the stylesheet's own default.
export function accentTones(settings) {
  const id = settings?.accentColor || 'green';
  if (id === 'custom') {
    const accent = hexToRgb(isHex(settings?.accentCustom) ? settings.accentCustom : '#2fa86b');
    return {
      accent: rgbToHex(accent),
      accentLight: rgbToHex(mix(accent, [255, 255, 255], 0.45)),
      accentDeep: rgbToHex(mix(accent, [0, 0, 0], 0.42)),
    };
  }
  const preset = ACCENT_PRESETS.find((p) => p.id === id);
  return !preset || preset.id === 'green' ? null : {
    accent: preset.accent, accentLight: preset.accentLight, accentDeep: preset.accentDeep,
  };
}

const MANAGED = [
  '--accent', '--accent-light', '--accent-deep', '--accent-rgb', '--accent-light-rgb', '--deep-rgb', '--dark-rgb', '--panel-rgb',
  '--text', '--text-dim', '--text-faint', '--ink-rgb', '--shade-rgb', '--glass-border', '--glass-shadow', '--select-panel',
  '--glass-bg', '--glass-bg-strong', '--glass-bg-soft', '--glass-k', '--blur-k',
  '--radius-lg', '--radius-md', '--radius-sm', '--radius-btn',
  '--bg-photo-url', '--bg-dim', '--bg-blur', '--bg-tint-rgb',
];

// Surfaces of each theme; `accent` is the accent as [r,g,b]. Returns CSS variables.
function paletteVars(themeId, accent, hasAccent) {
  const scale = (rgb, k, add = 0) => rgb.map((c) => Math.round(c * k + add)).join(', ');
  switch (themeId) {
    case 'amoled':
      return {
        '--dark-rgb': '0, 0, 0', '--panel-rgb': '16, 16, 18', '--select-panel': '#0A0A0B', '--glass-border': 'color-mix(in srgb, var(--accent) 28%, #000)',
      };
    case 'midnight':
      return {
        '--dark-rgb': '8, 14, 28', '--panel-rgb': '16, 26, 50', '--text': '#E8EEFA', '--text-dim': '#9FB0D0', '--text-faint': '#6C7FA3',
        '--select-panel': '#0C1426', '--glass-border': 'color-mix(in srgb, var(--accent) 34%, #070C18)',
      };
    case 'light':
      return {
        '--ink-rgb': '32, 52, 40', '--shade-rgb': '255, 255, 255', '--dark-rgb': '252, 255, 253', '--panel-rgb': '236, 246, 240',
        '--text': '#192b20', '--text-dim': '#506b59', '--text-faint': '#829a8b', '--select-panel': '#FFFFFF',
        '--glass-border': 'color-mix(in srgb, var(--accent) 30%, #FFFFFF)', '--glass-shadow': 'inset 0 1px 0 rgba(255,255,255,0.9), 0 12px 32px rgba(20,70,45,0.14)',
        '--bg-tint-rgb': '255, 255, 255',
      };
    case 'minimal':
      return {
        '--dark-rgb': '18, 18, 20', '--panel-rgb': '30, 30, 34', '--glass-bg': 'rgb(24, 24, 27)', '--glass-bg-strong': 'rgb(30, 30, 34)', '--glass-bg-soft': 'rgb(20, 20, 23)',
        '--glass-border': '#2D2D33', '--select-panel': '#18181B', '--radius-lg': '14px', '--radius-md': '11px', '--radius-sm': '8px', '--radius-btn': '8px',
      };
    default: // winmoding: the surfaces are the accent at ~10% strength (as accent.js does)
      return hasAccent ? { '--dark-rgb': scale(accent, 0.1, 1), '--panel-rgb': scale(accent, 0.2, 1) } : {};
  }
}

// Which full-app interface is active: the classic Library, Eternal-style Play or
// the Legacy Launcher-inspired Launcher. Anything unknown falls back to Library.
export function interfaceOf(settings) {
  const v = settings?.homeLayout;
  return v === 'play' || v === 'legacy' ? v : 'library';
}

// bgUrl: an object URL of the chosen picture (or null).
export function applyAppearance(settings, bgUrl) {
  const root = document.documentElement;
  for (const v of MANAGED) root.style.removeProperty(v);

  const iface = interfaceOf(settings);
  root.dataset.interface = iface;

  const theme = THEMES.find((t) => t.id === settings?.theme) || THEMES[0];
  const tones = accentTones(settings);
  const vars = {};
  let accent = [47, 168, 107];
  if (tones) {
    accent = hexToRgb(tones.accent);
    Object.assign(vars, {
      '--accent': tones.accent, '--accent-light': tones.accentLight, '--accent-deep': tones.accentDeep,
      '--accent-rgb': accent.join(', '), '--accent-light-rgb': hexToRgb(tones.accentLight).join(', '), '--deep-rgb': hexToRgb(tones.accentDeep).join(', '),
    });
  }

  const wantUiMode = settings?.uiMode === 'new' ? 'new' : 'old';
  // Graphite (Library + new mode) has its own matte palette in unslop.css: a light
  // theme chosen earlier must not leave dark text on Graphite's dark surfaces.
  const graphite = iface === 'library' && wantUiMode === 'new';
  const usePalette = iface === 'library' && !graphite;

  if (usePalette) {
    Object.assign(vars, paletteVars(theme.id, accent, !!tones));

    // Glass: 50 = as designed; 0 = clear, 100 = twice as dense / blurred (flat themes have neither).
    const opacity = clamp(settings?.glassOpacity, 0, 100, 50);
    const blur = clamp(settings?.glassBlur, 0, 100, 50);
    if (!theme.flat) {
      vars['--glass-k'] = String(Math.max(0.12, opacity / 50));
      vars['--blur-k'] = String(blur / 50);
    }

    if (bgUrl) {
      vars['--bg-photo-url'] = `url("${bgUrl}")`;
      vars['--bg-dim'] = String(clamp(settings?.bgDim, 0, 100, 50) / 100);
      vars['--bg-blur'] = `${clamp(settings?.bgBlur, 0, 30, 0)}px`;
    }
  }

  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.style.colorScheme = usePalette && theme.id === 'light' ? 'light' : 'dark';
  root.dataset.theme = usePalette ? theme.id : 'winmoding';
  root.dataset.flat = usePalette && theme.flat ? 'true' : 'false';
  root.dataset.bg = usePalette && bgUrl ? 'image' : 'none';
  root.dataset.density = ['compact', 'roomy'].includes(settings?.density) ? settings.density : 'normal';
  // Play and Legacy bring their own complete look; the Graphite stylesheet is for Library only.
  const uiMode = iface === 'library' ? wantUiMode : 'old';
  root.dataset.uiMode = uiMode;
  if (typeof window !== 'undefined' && typeof window.__wmSetUiMode === 'function') window.__wmSetUiMode(uiMode);
}

export const uiZoomFactor = (settings) => clamp(settings?.uiScale, 80, 130, 100) / 100;
