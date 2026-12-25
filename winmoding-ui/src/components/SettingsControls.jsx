// Общие примитивы управления для всех стилей настроек (Библиотека / Игровой / Лаунчер).
// Здесь только логика слайдера и записи клавиши — визуально они оформляются по-разному
// в каждом интерфейсе через свои классы-обёртки.
import { useEffect, useState } from 'react';
import { captureBinding, formatBinding } from '../utils/keybind.js';

export function Slider({
  label, value, min, max, step = 1, unit = '', onChange, disabled, commitOnRelease = false,
}) {
  const [draft, setDraft] = useState(null);
  const shown = draft ?? value;
  const release = () => {
    if (draft !== null && commitOnRelease && draft !== value) onChange(draft);
    setDraft(null);
  };
  return (
    <label className={`appearance-slider ${disabled ? 'is-disabled' : ''}`}>
      <span className="appearance-slider-label">{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={shown} disabled={disabled}
        onChange={(e) => { const v = Number(e.target.value); setDraft(v); if (!commitOnRelease) onChange(v); }}
        onPointerUp={release} onPointerCancel={release} onKeyUp={release} onBlur={release}
      />
      <output>{shown}{unit}</output>
    </label>
  );
}

export function KeybindRecorder({ value, onChange, onReset }) {
  const [recording, setRecording] = useState(false);
  useEffect(() => {
    if (!recording) return undefined;
    function onKeyDown(e) {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') { setRecording(false); return; }
      const next = captureBinding(e);
      if (next) { onChange(next); setRecording(false); }
    }
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [recording, onChange]);
  return (
    <div className="keybind-recorder">
      <button type="button" className={`keybind-value ${recording ? 'recording' : ''}`} onClick={() => setRecording(true)}>
        {recording ? 'Нажмите клавиши…' : formatBinding(value)}
      </button>
      <button type="button" className="btn-text" onClick={() => { setRecording(false); onReset(); }}>Сбросить</button>
    </div>
  );
}
