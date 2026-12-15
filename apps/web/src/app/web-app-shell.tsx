'use client';

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MainNavigation } from './main-navigation';

export function WebAppShell({ children, variant = 'app' }: { children: ReactNode; variant?: 'home' | 'app' }) {
  const [collapsed, setCollapsed] = useState(false);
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

    const focusableItems = () => Array.from(
      navigation?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [],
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

    const desktopViewport = window.matchMedia('(min-width: 861px)');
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
    <div className={`watch-app-shell${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}>
      <MainNavigation
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        variant={variant}
        navigationRef={navigationRef}
        onCollapse={() => setCollapsed((value) => !value)}
        onCloseMobile={closeMobileNavigation}
      />
      <div className="watch-app-main">
        <button
          className="watch-mobile-nav-toggle"
          ref={mobileToggleRef}
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="watch-main-navigation"
          onClick={openMobileNavigation}
        >
          <span aria-hidden="true">☰</span>
          <span>Menu</span>
        </button>
        {children}
      </div>
    </div>
  );
}
