// Clean loading screen: launcher logo, title, subtle caption and a slim progress bar.
import logo from '../assets/logo.png';

export default function LoadingScreen() {
  return (
    <div className="loading-screen">
      <div className="loading-screen-content">
        <img className="loading-screen-logo" src={logo} alt="" draggable={false} />
        <h1 className="loading-screen-title">WinModing</h1>
        <div className="loading-screen-sub">Подготовка библиотеки…</div>
        <div className="loading-bar-track">
          <div className="loading-bar-fill" />
        </div>
      </div>
    </div>
  );
}
