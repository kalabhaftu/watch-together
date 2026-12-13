'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { RefObject } from 'react';
import { NotificationNavLink } from './notifications/notification-nav-link';

const sections = [
  {
    label: 'Watch',
    links: [
      { label: 'Home', href: '/', glyph: 'H' },
      { label: 'Discover', href: '/discover', glyph: 'D' },
      { label: 'Rooms', href: '/rooms', glyph: 'R' },
    ],
  },
  {
    label: 'Community',
    links: [
      { label: 'Friends', href: '/friends', glyph: 'F' },
      { label: 'Messages', href: '/messages', glyph: 'M' },
      { label: 'Notifications', href: '/notifications', glyph: 'N' },
    ],
  },
  {
    label: 'Your library',
    links: [
      { label: 'Media library', href: '/media-library', glyph: 'L' },
      { label: 'Watchlist', href: '/watchlist', glyph: 'W' },
      { label: 'Watch history', href: '/watch-history', glyph: 'T' },
      { label: 'Account', href: '/account', glyph: 'A' },
    ],
  },
];

function isCurrentPath(pathname: string, href: string): boolean {
  return href === '/' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export function MainNavigation({
  collapsed,
  mobileOpen,
  variant,
  navigationRef,
  onCollapse,
  onCloseMobile,
}: {
  collapsed: boolean;
  mobileOpen: boolean;
  variant: 'home' | 'app';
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
          <Link className="watch-sidebar-brand" href="/" aria-label="Watch home" onClick={onCloseMobile}>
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
            <span aria-hidden="true">{collapsed ? '›' : '‹'}</span>
          </button>
          <button className="watch-nav-close" type="button" aria-label="Close navigation" onClick={onCloseMobile}>
            <span aria-hidden="true">×</span>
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
                        <span className="watch-nav-glyph" aria-hidden="true">{glyph}</span>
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
                        <span className="watch-nav-glyph" aria-hidden="true">{glyph}</span>
                        <span className="watch-nav-label">{label}</span>
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>

        {variant === 'home' ? (
          <div className="watch-nav-account-actions">
            <Link className="watch-nav-link" href="/login" onClick={onCloseMobile}>
              <span className="watch-nav-glyph" aria-hidden="true">↪</span>
              <span className="watch-nav-label">Sign in</span>
            </Link>
            <Link className="watch-nav-create" href="/register" onClick={onCloseMobile}>
              <span className="watch-nav-label">Create account</span>
              <span className="watch-nav-create-short" aria-hidden="true">+</span>
            </Link>
          </div>
        ) : null}
      </aside>
    </>
  );
}
