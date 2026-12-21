'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Home01Icon,
  CompassIcon,
  MeetingRoomIcon,
  UserGroupIcon,
  Message01Icon,
  Notification02Icon,
  FolderVideoIcon,
  Bookmark01Icon,
  TimeQuarterIcon,
  Settings01Icon,
  SidebarLeft01Icon,
  Cancel01Icon,
  InformationCircleIcon,
} from '@hugeicons/core-free-icons';
import type { RefObject } from 'react';
import { NotificationNavLink } from './notifications/notification-nav-link';

const sections = [
  {
    label: 'Browse',
    links: [
      { label: 'Home', href: '/home', glyph: Home01Icon },
      { label: 'Discover', href: '/discover', glyph: CompassIcon },
      { label: 'Rooms', href: '/rooms', glyph: MeetingRoomIcon },
    ],
  },
  {
    label: 'Community',
    links: [
      { label: 'Friends', href: '/friends', glyph: UserGroupIcon },
      { label: 'Messages', href: '/messages', glyph: Message01Icon },
      { label: 'Notifications', href: '/notifications', glyph: Notification02Icon },
    ],
  },
  {
    label: 'Your library',
    links: [
      { label: 'Media library', href: '/media-library', glyph: FolderVideoIcon },
      { label: 'Watchlist', href: '/watchlist', glyph: Bookmark01Icon },
      { label: 'History', href: '/watch-history', glyph: TimeQuarterIcon },
      { label: 'Settings', href: '/account', glyph: Settings01Icon },
    ],
  },
];

function isCurrentPath(pathname: string, href: string): boolean {
  return href === '/' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export function MainNavigation({
  collapsed,
  mobileOpen,
  navigationRef,
  onCollapse,
  onCloseMobile,
}: {
  collapsed: boolean;
  mobileOpen: boolean;
  navigationRef: RefObject<HTMLElement | null>;
  onCollapse(): void;
  onCloseMobile(): void;
}) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen ? (
        <button className="watch-nav-backdrop" type="button" aria-label="Close navigation" onClick={onCloseMobile} />
      ) : null}
      <aside
        ref={navigationRef}
        className={`watch-sidebar${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? true : undefined}
        aria-label="Watch navigation"
      >
        <div className="watch-sidebar-heading">
          <Link className="watch-sidebar-brand" href="/home" aria-label="Watch home" onClick={onCloseMobile}>
            <img src="/mark.svg" width="32" height="32" alt="" />
            <span className="watch-nav-label">watch</span>
          </Link>
          <button
            className="watch-nav-collapse"
            type="button"
            aria-expanded={!collapsed}
            aria-controls="watch-main-navigation"
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            onClick={onCollapse}
          >
            <HugeiconsIcon icon={SidebarLeft01Icon} size={20} aria-hidden />
          </button>
          <button className="watch-nav-close" type="button" aria-label="Close navigation" onClick={onCloseMobile}>
            <HugeiconsIcon icon={Cancel01Icon} size={20} aria-hidden />
          </button>
        </div>

        <nav id="watch-main-navigation" className="watch-nav" aria-label="Main navigation">
          {sections.map((section) => (
            <section className="watch-nav-section" key={section.label} aria-label={section.label}>
              <h2 className="watch-nav-section-title watch-nav-label">{section.label}</h2>
              <ul>
                {section.links.map(({ label, href, glyph }) => (
                  <li key={href}>
                    {label === 'Notifications' ? (
                      <NotificationNavLink
                        className={`watch-nav-link${isCurrentPath(pathname, href) ? ' is-current' : ''}`}
                        current={isCurrentPath(pathname, href)}
                        onNavigate={onCloseMobile}
                      >
                        <HugeiconsIcon icon={glyph} size={20} strokeWidth={1.65} aria-hidden />
                        <span className="watch-nav-label">{label}</span>
                      </NotificationNavLink>
                    ) : (
                      <Link
                        className={`watch-nav-link${isCurrentPath(pathname, href) ? ' is-current' : ''}`}
                        href={href}
                        aria-label={label}
                        aria-current={isCurrentPath(pathname, href) ? 'page' : undefined}
                        title={collapsed ? label : undefined}
                        onClick={onCloseMobile}
                      >
                        <HugeiconsIcon icon={glyph} size={20} strokeWidth={1.65} aria-hidden />
                        <span className="watch-nav-label">{label}</span>
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <details className="nav-legal">
            <summary className="watch-nav-link" title="Legal" aria-label="Legal">
              <HugeiconsIcon icon={InformationCircleIcon} size={20} aria-hidden />
              <span className="watch-nav-label">Legal</span>
            </summary>
            <Link href="/terms" onClick={onCloseMobile}>
              Terms
            </Link>
            <Link href="/privacy" onClick={onCloseMobile}>
              Privacy
            </Link>
          </details>
        </nav>
      </aside>
    </>
  );
}
