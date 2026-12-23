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

(function applyInitialUiMode() {
  let mode = 'old';
  try {
    const prefs = JSON.parse(localStorage.getItem('winmoding.uiPrefs') || '{}');
    if (prefs && prefs.uiMode === 'new') mode = 'new';
  } catch { /* default glass style */ }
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
