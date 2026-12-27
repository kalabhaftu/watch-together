'use client';

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { HugeiconsIcon } from '@hugeicons/react';
import { Menu01Icon, Home01Icon, MeetingRoomIcon, Message01Icon, CompassIcon } from '@hugeicons/core-free-icons';
import { usePathname } from 'next/navigation';
import { CommandPalette } from './ui/command-palette/command-palette';
import { NetworkStatusIndicator } from './ui/network-status-indicator';
import { ViewerProvider, ViewerLink } from './viewer';
import { MainNavigation } from './main-navigation';
import { NotificationSounds } from './notification-sounds';

const shortcuts = [
  ['/home', 'Home', Home01Icon],
  ['/discover', 'Discover', CompassIcon],
  ['/rooms', 'Rooms', MeetingRoomIcon],
  ['/messages', 'Messages', Message01Icon],
] as const;

export function WebAppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isRoomRoute = pathname.startsWith('/rooms/');
  const [collapsed, setCollapsed] = useState(() => pathname.startsWith('/rooms/'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigationRef = useRef<HTMLElement | null>(null);
  const mobileToggleRef = useRef<HTMLButtonElement | null>(null);
  const restoreToggleFocusRef = useRef(true);

  const closeMobileNavigation = useCallback(() => {
    if (!mobileOpen) return;
    setMobileOpen(false);
  }, [mobileOpen]);

  useLayoutEffect(() => {
    if (!mobileOpen) return;
    const navigation = navigationRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusableItems = () =>
      Array.from(navigation?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), summary') ?? []).filter(
        (item) => item.getClientRects().length > 0,
      );
    focusableItems()[0]?.focus({ preventScroll: true });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMobileNavigation();
        return;
      }
      if (event.key !== 'Tab') return;

      const items = focusableItems();
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) return;
      if (!navigation?.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    const desktopViewport = window.matchMedia('(width > 860px)');
    function handleViewportChange(event: MediaQueryListEvent) {
      if (!event.matches) return;
      // The desktop sidebar remains visible, so leave focus where it is instead of
      // moving it to the mobile-only Menu button as the drawer closes.
      restoreToggleFocusRef.current = false;
      setMobileOpen(false);
    }

    document.addEventListener('keydown', handleKeyDown);
    desktopViewport.addEventListener('change', handleViewportChange);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      desktopViewport.removeEventListener('change', handleViewportChange);
      if (restoreToggleFocusRef.current) mobileToggleRef.current?.focus({ preventScroll: true });
      restoreToggleFocusRef.current = true;
    };
  }, [closeMobileNavigation, mobileOpen]);

  function openMobileNavigation() {
    setMobileOpen(true);
    window.requestAnimationFrame(() => {
      navigationRef.current?.querySelector<HTMLElement>('a[href]')?.focus({ preventScroll: true });
    });
  }

  return (
    <ViewerProvider>
      <NotificationSounds />
      <div className={`watch-app-shell${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}>
        <MainNavigation
          collapsed={collapsed}
          mobileOpen={mobileOpen}
          navigationRef={navigationRef}
          onCollapse={() => setCollapsed((value) => !value)}
          onCloseMobile={closeMobileNavigation}
        />
        <div className="watch-app-main" inert={mobileOpen}>
          {!isRoomRoute ? (
            <header className="watch-topbar">
              <Link href="/home" className="watch-mobile-brand">
                <img src="/mark.svg" width="30" height="30" alt="" />
                watch
              </Link>
              <div className="watch-topbar-actions">
                {!mobileOpen && <CommandPalette variant="icon" />}
                <NetworkStatusIndicator />
                <ViewerLink />
              </div>
            </header>
          ) : null}
          {children}
          <nav className="mobile-dock" aria-label="Shortcuts">
            {shortcuts.map(([href, label, icon]) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href || pathname.startsWith(href + '/') ? 'page' : undefined}
              >
                <HugeiconsIcon icon={icon} size={21} aria-hidden />
                {label}
              </Link>
            ))}
            <button
              className="watch-mobile-nav-toggle"
              ref={mobileToggleRef}
              type="button"
              aria-expanded={mobileOpen}
              aria-controls="watch-main-navigation"
              onClick={openMobileNavigation}
            >
              <HugeiconsIcon icon={Menu01Icon} size={21} aria-hidden />
              <span>Menu</span>
            </button>
          </nav>
        </div>
      </div>
    </ViewerProvider>
  );
}
