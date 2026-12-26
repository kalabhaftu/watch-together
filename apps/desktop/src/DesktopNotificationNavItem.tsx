import { useDesktopNotificationUnreadCount } from './useDesktopNotificationUnreadCount';
import { HugeiconsIcon } from '@hugeicons/react';
import { Notification02Icon } from '@hugeicons/core-free-icons';

export function DesktopNotificationNavItem({ active, onClick }: { active: boolean; onClick(): void }) {
  const unreadCount = useDesktopNotificationUnreadCount();
  const label = unreadCount !== null && unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications';
  return (
    <button aria-current={active ? 'page' : undefined} aria-label={label} className={`nav-item${active ? ' nav-item-active' : ''}`} onClick={onClick} type="button">
      <HugeiconsIcon icon={Notification02Icon} size={21} aria-hidden />
      <span className="desktop-notification-nav-label desktop-nav-label">Notifications</span>
      {unreadCount !== null && unreadCount > 0 ? <span className="desktop-notification-nav-count">{unreadCount > 99 ? '99+' : unreadCount}</span> : null}
    </button>
  );
}
