'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useViewer } from '../../viewer';
import { WEB_NAVIGATION_COMMANDS, type NavigationCommand } from './commands';

function filterCommands(query: string): NavigationCommand[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...WEB_NAVIGATION_COMMANDS];

  return WEB_NAVIGATION_COMMANDS.filter((command) => {
    const searchableText = `${command.label} ${command.keywords} ${command.href}`.toLocaleLowerCase();
    return terms.every((term) => searchableText.includes(term));
  });
}

export function useCommandPalette(onNavigate: (command: NavigationCommand) => void) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const signedIn = Boolean(useViewer());
  const commands = useMemo(
    () => filterCommands(query).filter((command) => !signedIn || !['login', 'register'].includes(command.id)),
    [query, signedIn],
  );
  const selectedIndex = commands.length > 0 ? Math.min(activeIndex, commands.length - 1) : -1;

  const openPalette = useCallback((restoreTarget: HTMLElement | null) => {
    if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return;
    previousFocusRef.current = restoreTarget;
    setQuery('');
    setActiveIndex(0);
    setIsOpen(true);
  }, []);

  const closePalette = useCallback(() => setIsOpen(false), []);

  const updateQuery = useCallback((value: string) => {
    setQuery(value);
    setActiveIndex(0);
  }, []);

  const selectCommand = useCallback(
    (command: NavigationCommand) => {
      setIsOpen(false);
      onNavigate(command);
    },
    [onNavigate],
  );

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      const opensPalette = (event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === 'k';
      if (opensPalette) {
        if (!isOpen && document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return;
        event.preventDefault();
        if (isOpen) {
          closePalette();
          return;
        }
        const activeElement = document.activeElement;
        openPalette(activeElement instanceof HTMLElement ? activeElement : null);
        return;
      }

      if (isOpen && event.key === 'Escape') {
        event.preventDefault();
        closePalette();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [closePalette, isOpen, openPalette]);

  useEffect(() => {
    if (!isOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const previousFocus = previousFocusRef.current;
        if (previousFocus?.isConnected) previousFocus.focus();
        else triggerRef.current?.focus();
      }
      return;
    }

    wasOpenRef.current = true;
    const frame = window.requestAnimationFrame(() => searchRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen]);

  const handleDialogKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.target === searchRef.current && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        if (commands.length === 0) return;
        event.preventDefault();
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        setActiveIndex((current) => (current + direction + commands.length) % commands.length);
        return;
      }

      if (event.target === searchRef.current && event.key === 'Enter' && selectedIndex >= 0) {
        event.preventDefault();
        selectCommand(commands[selectedIndex]!);
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        closePalette();
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const focusIsOutsideDialog = !dialogRef.current?.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || focusIsOutsideDialog)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || focusIsOutsideDialog)) {
        event.preventDefault();
        first?.focus();
      }
    },
    [closePalette, commands, selectedIndex, selectCommand],
  );

  const activeOptionId = selectedIndex >= 0 ? `watch-command-option-${commands[selectedIndex]!.id}` : undefined;

  useEffect(() => {
    if (!isOpen || !activeOptionId) return;
    document.getElementById(activeOptionId)?.scrollIntoView({ block: 'nearest' });
  }, [activeOptionId, isOpen]);

  return {
    activeIndex: selectedIndex,
    activeOptionId,
    closePalette,
    commands,
    dialogRef,
    handleDialogKeyDown,
    isOpen,
    openPalette,
    query,
    searchRef,
    selectCommand,
    setActiveIndex,
    triggerRef,
    updateQuery,
  };
}
