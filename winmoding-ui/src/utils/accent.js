// Accent colour presets. Each gives the three tones the stylesheet is built
// on: `accent` (main), `accentLight` (its light partner in gradients/text) and
// `accentDeep` (a dark shade). The default preset sets nothing, so the
// stylesheet's own green colours stay untouched.
export const ACCENT_PRESETS = [
  { id: 'green', name: 'Изумруд', accent: '#2fa86b', accentLight: '#78e6aa', accentDeep: '#1c583b' },
  { id: 'sky', name: 'Небо', accent: '#3F7FD9', accentLight: '#8DBDFF', accentDeep: '#274F8F' },
  { id: 'mint', name: 'Мята', accent: '#3E9B78', accentLight: '#8FE0BC', accentDeep: '#22624B' },
  { id: 'lilac', name: 'Сирень', accent: '#8B63C9', accentLight: '#C7A8F5', accentDeep: '#5A3C8C' },
  { id: 'peach', name: 'Персик', accent: '#D1704A', accentLight: '#F6B08A', accentDeep: '#8F4529' },
  { id: 'aqua', name: 'Бирюза', accent: '#2E9AA8', accentLight: '#7FD8E4', accentDeep: '#1B6470' },
];

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const VARS = ['--accent', '--accent-light', '--accent-deep', '--accent-rgb', '--accent-light-rgb', '--deep-rgb', '--dark-rgb', '--panel-rgb'];

export function applyAccent(id) {
  const root = document.documentElement;
  const preset = ACCENT_PRESETS.find((p) => p.id === id);
  if (!preset || preset.id === 'green') {
    for (const v of VARS) root.style.removeProperty(v);
    return;
  }
  const accent = hexToRgb(preset.accent);
  const light = hexToRgb(preset.accentLight);
  const deep = hexToRgb(preset.accentDeep);
  const scale = (rgb, k, add = 0) => rgb.map((c) => Math.round(c * k + add)).join(', ');
  root.style.setProperty('--accent', preset.accent);
  root.style.setProperty('--accent-light', preset.accentLight);
  root.style.setProperty('--accent-deep', preset.accentDeep);
  root.style.setProperty('--accent-rgb', accent.join(', '));
  root.style.setProperty('--accent-light-rgb', light.join(', '));
  root.style.setProperty('--deep-rgb', deep.join(', '));
  root.style.setProperty('--dark-rgb', scale(accent, 0.1, 1));
  root.style.setProperty('--panel-rgb', scale(accent, 0.2, 1));
}
