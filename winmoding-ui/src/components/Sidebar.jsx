import {
  HomeIcon, SearchIcon, LibraryIcon, SettingsIcon, ShirtIcon, CameraIcon, LayersIcon, BarChartIcon, ModrinthIcon,
} from './Icons.jsx';
import AccountFace from './AccountFace.jsx';
import { useOrder } from '../utils/useOrder.js';

export default function Sidebar({
  page, onNavigate, account, onOpenAccounts, showBuilderTools, showStats, showSearch = true, avatarMode = 'classic',
}) {
  // Icons can be dragged to change their order (saved in settings).
  const items = {
    home: { title: 'Главная', Icon: HomeIcon, visible: true },
    search: { title: 'Поиск', Icon: SearchIcon, visible: showSearch },
    library: { title: 'Библиотека', Icon: LibraryIcon, visible: true },
    skins: { title: 'Скины', Icon: ShirtIcon, visible: true },
    screenshots: { title: 'Скриншоты', Icon: CameraIcon, visible: true },
    stats: { title: 'Статистика', Icon: BarChartIcon, visible: showStats },
    schematics: { title: 'Схематики', Icon: LayersIcon, visible: showBuilderTools },
  };
  const { order, itemProps } = useOrder('sidebarOrder', Object.keys(items));

  return (
    <div className="sidebar">
      <div className="sidebar-avatar-wrap">
        <button
          className="sidebar-avatar"
          onClick={onOpenAccounts}
          title={account ? `${account.name} — аккаунты` : 'Аккаунты'}
        >
          <AccountFace account={account} size={48} plain={avatarMode !== 'skin'} />
        </button>
      </div>

      {order.map((id) => {
        const item = items[id];
        if (!item || !item.visible) return null;
        const Icon = item.Icon;
        return (
          <button
            key={id}
            className={`sidebar-icon ${page === id ? 'active' : ''}`}
            onClick={() => onNavigate(id)}
            title={item.title}
            {...itemProps(id)}
          >
            <Icon />
          </button>
        );
      })}

      <div className="sidebar-spacer" />

      {/* Modrinth lives at the bottom, right above Settings. */}
      <button
        className={`sidebar-icon sidebar-modrinth ${page === 'modrinth' ? 'active' : ''}`}
        onClick={() => onNavigate('modrinth')}
        title="Modrinth"
      >
        <ModrinthIcon width={21} height={21} />
      </button>
      <button className={`sidebar-icon ${page === 'settings' ? 'active' : ''}`} onClick={() => onNavigate('settings')} title="Настройки">
        <SettingsIcon />
      </button>
    </div>
  );
}
