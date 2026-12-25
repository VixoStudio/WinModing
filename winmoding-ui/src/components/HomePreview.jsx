// Миниатюра интерфейса для карточек выбора (Настройки → Интерфейс и первый запуск).
// Чистый CSS: три узнаваемых силуэта — Библиотека, Игровой (Eternal) и Лаунчер.
import './home-preview.css';

export default function HomePreview({ id }) {
  if (id === 'play') {
    return (
      <div className="hsl-preview hsl-play" aria-hidden="true">
        <span className="hsl-sky" />
        <span className="hsl-moon" />
        <span className="hsl-hill hsl-hill-1" />
        <span className="hsl-hill hsl-hill-2" />
        <span className="hsl-fig" />
        <span className="hsl-chip hsl-chip-1" />
        <span className="hsl-chip hsl-chip-2" />
        <span className="hsl-chip hsl-chip-3" />
        <span className="hsl-playbar" />
      </div>
    );
  }
  if (id === 'legacy') {
    return (
      <div className="hsl-preview hsl-legacy" aria-hidden="true">
        <span className="hsl-daysky" />
        <span className="hsl-sun" />
        <span className="hsl-cloud" />
        <span className="hsl-grass hsl-grass-1" />
        <span className="hsl-grass hsl-grass-2" />
        <span className="hsl-panel hsl-panel-console" />
        <span className="hsl-panel hsl-panel-library" />
        <span className="hsl-greenbar" />
      </div>
    );
  }
  return (
    <div className="hsl-preview hsl-library" aria-hidden="true">
      <span className="hsl-side" />
      <span className="hsl-topbar" />
      <span className="hsl-tile hsl-tile-1" />
      <span className="hsl-tile hsl-tile-2" />
      <span className="hsl-tile hsl-tile-3" />
      <span className="hsl-tile hsl-tile-4" />
    </div>
  );
}
