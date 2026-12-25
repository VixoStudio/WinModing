import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';

import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/manrope/800.css';
import '@fontsource/unbounded/500.css';
import '@fontsource/unbounded/700.css';
import '@fontsource/unbounded/800.css';
import './index.css';
import './liquid-glass.css';
import './appearance.css';
import './wincontrols.css';
import './interface-skins.css';
import unslopCss from './unslop.css?raw';
import { installExitAnimations } from './utils/exitAnimations.js';

// Two interface modes:
//   'new' (default) — quiet neutral desktop chrome (unslop.css)
//   'old'           — the previous green glass look (stylesheet removed at runtime)
const unslopStyle = document.createElement('style');
unslopStyle.id = 'wm-unslop-style';
unslopStyle.textContent = unslopCss;

function setUiMode(mode) {
  const old = mode === 'old';
  if (old) {
    if (unslopStyle.parentNode) unslopStyle.parentNode.removeChild(unslopStyle);
  } else if (!unslopStyle.parentNode) {
    document.head.appendChild(unslopStyle);
  }
  document.documentElement.dataset.uiMode = old ? 'old' : 'new';
}
window.__wmSetUiMode = setUiMode;

// Interface choice + ui mode before the first paint: never show Graphite/light-theme
// variables while Play or Legacy is active, and never flash the Library palette.
let initialPrefs = {};
try { initialPrefs = JSON.parse(localStorage.getItem('winmoding.uiPrefs') || '{}') || {}; } catch { /* default look */ }
const initialInterface = initialPrefs.homeLayoutChosen === true && (initialPrefs.homeLayout === 'play' || initialPrefs.homeLayout === 'legacy')
  ? initialPrefs.homeLayout : 'library';
document.documentElement.dataset.interface = initialInterface;
(function applyInitialUiMode() {
  const mode = initialInterface === 'library' && initialPrefs.uiMode === 'new' ? 'new' : 'old';
  setUiMode(mode);
})();

installExitAnimations();

// Apply the worm-instead-of-progress-bars choice before the first paint, so the
// loading screen already shows the right one (the real setting arrives later).
try { document.documentElement.dataset.worm = localStorage.getItem('winmoding.worm') === '1' ? 'true' : 'false'; } catch { /* default look */ }

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
