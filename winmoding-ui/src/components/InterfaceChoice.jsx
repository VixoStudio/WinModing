// Первый запуск на устройстве: спрашиваем, какой интерфейс поставить.
// Выбор сохраняется в настройках (homeLayoutChosen), больше окно не появляется.
// Сменить интерфейс можно в любой момент: Настройки → Интерфейс.
import { useEffect, useRef, useState } from 'react';
import HomePreview from './HomePreview.jsx';

export const INTERFACE_CHOICES = [
  {
    id: 'library',
    name: 'Библиотека',
    badge: 'Классика',
    desc: 'Привычный экран с недавними мирами и сеткой сборок, боковым меню и темами оформления.',
    points: ['Темы, акцент, стекло и свои обои', 'Недавние миры и серверы', 'Папки и плитки сборок'],
  },
  {
    id: 'play',
    name: 'Игровой',
    badge: 'Новое',
    desc: 'Ночная сцена, 3D-персонаж вашего скина, быстрые разделы и панель запуска. В духе Eternal — без рекламы.',
    points: ['Мятное стекло на всех страницах', '3D-персонаж и гардероб', 'Своя картинка за персонажем'],
  },
  {
    id: 'legacy',
    name: 'Лаунчер',
    badge: 'Новое',
    desc: 'Солнечный пейзаж, компактная панель запуска и большая зелёная кнопка «Играть». В духе Legacy Launcher и TLauncher — без рекламы.',
    points: ['Тёмное стекло и зелёные кнопки', 'Панель запуска и список сборок', 'Единый стиль настроек и разделов'],
  },
];

export default function InterfaceChoice({ onChoose }) {
  const [picked, setPicked] = useState(null);
  const refs = useRef({});

  // Стрелки ←/→ переводят фокус между вариантами, Enter/Space выбирают.
  useEffect(() => {
    refs.current.library?.focus();
  }, []);

  // Tab/стрелки не выпускают фокус за пределы трёх вариантов (focus trap).
  // Слушаем документ, а не только карточку: даже если фокус ушёл на фон или
  // titlebar, Tab вернёт его к вариантам выбора.
  useEffect(() => {
    function onKeyDown(e) {
      const order = INTERFACE_CHOICES.map((o) => o.id);
      if (e.key === 'Tab') {
        e.preventDefault();
        const cur = picked && order.includes(picked) ? order.indexOf(picked) : 0;
        const next = order[(cur + (e.shiftKey ? -1 : 1) + order.length) % order.length];
        setPicked(next);
        refs.current[next]?.focus();
        return;
      }
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const cur = picked && order.includes(picked) ? order.indexOf(picked) : 0;
      const delta = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
      const next = order[(cur + delta + order.length) % order.length];
      setPicked(next);
      refs.current[next]?.focus();
    }
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [picked]);

  return (
    <div className="ifc-choice-overlay" role="dialog" aria-modal="true" aria-labelledby="ifc-choice-title">
      <div className="ifc-choice-card">
        <div className="ifc-choice-kicker">Первый запуск</div>
        <h2 className="ifc-choice-title" id="ifc-choice-title">Какой интерфейс выбрать?</h2>
        <p className="ifc-choice-sub">
          Выберите, как будет выглядеть лаунчер. Все разделы, сборки, настройки и моды доступны в любом интерфейсе —
          поменять его можно в любой момент в «Настройках → Интерфейс».
        </p>

        <div className="ifc-choice-grid">
          {INTERFACE_CHOICES.map((o) => (
            <button
              key={o.id}
              ref={(el) => { refs.current[o.id] = el; }}
              type="button"
              className={`ifc-choice-option ${picked === o.id ? 'is-picked' : ''}`}
              onMouseEnter={() => setPicked(o.id)}
              onFocus={() => setPicked(o.id)}
              onClick={() => onChoose(o.id)}
            >
              <div className="ifc-choice-preview"><HomePreview id={o.id} /></div>
              <div className="ifc-choice-name-row">
                <span className="ifc-choice-name">{o.name}</span>
                <span className={`hsl-badge ${o.badge === 'Новое' ? 'is-new' : ''}`}>{o.badge}</span>
              </div>
              <div className="ifc-choice-desc">{o.desc}</div>
              <ul className="ifc-choice-points">
                {o.points.map((p) => <li key={p}>{p}</li>)}
              </ul>
              <span className="ifc-choice-go">Выбрать</span>
            </button>
          ))}
        </div>

        <div className="ifc-choice-foot">
          <span>Выбор сохранится на этом устройстве.</span>
          <span className="ifc-choice-keys"><kbd>←</kbd><kbd>→</kbd> выбрать · <kbd>Enter</kbd> применить</span>
        </div>
      </div>
    </div>
  );
}
