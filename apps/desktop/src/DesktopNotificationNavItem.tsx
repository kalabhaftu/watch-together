import { useDesktopNotificationUnreadCount } from './useDesktopNotificationUnreadCount';

export function DesktopNotificationNavItem({ active, onClick }: { active: boolean; onClick(): void }) {
  const unreadCount = useDesktopNotificationUnreadCount();
  const label = unreadCount !== null && unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications';
  return (
    <button aria-current={active ? 'page' : undefined} aria-label={label} className={`nav-item${active ? ' nav-item-active' : ''}`} onClick={onClick} type="button">
      <span className="nav-indicator" aria-hidden="true" />
      <span className="desktop-notification-nav-label">Notifications</span>
      {unreadCount !== null && unreadCount > 0 ? <span className="desktop-notification-nav-count">{unreadCount > 99 ? '99+' : unreadCount}</span> : null}
    </button>
  );
}
