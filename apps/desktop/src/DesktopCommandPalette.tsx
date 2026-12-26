import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Search01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import type { DesktopMainView } from './desktop-contracts';

type DesktopCommand = {
  id: DesktopMainView;
  label: string;
  keywords: string;
};

const COMMANDS: DesktopCommand[] = [
  { id: 'home', label: 'Go to home', keywords: 'dashboard overview start' },
  { id: 'rooms', label: 'Go to rooms', keywords: 'room directory watch party' },
  { id: 'friends', label: 'Go to friends', keywords: 'people requests social' },
  { id: 'notifications', label: 'Open notifications', keywords: 'alerts activity unread' },
  { id: 'messages', label: 'Open messages', keywords: 'direct messages inbox chat' },
  { id: 'discover', label: 'Discover movies and TV', keywords: 'tmdb trending search films shows catalog' },
  { id: 'watchlist', label: 'Open my watchlist', keywords: 'saved media films shows' },
  { id: 'history', label: 'Open watch history', keywords: 'recently watched progress' },
  { id: 'media-library', label: 'Open media library', keywords: 'private uploads stored videos files' },
  { id: 'account', label: 'Open account settings', keywords: 'profile preferences settings' },
];

export function DesktopCommandPalette({ onNavigate }: { onNavigate(view: DesktopMainView): void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const commands = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return COMMANDS;
    return COMMANDS.filter(({ label, keywords }) => `${label} ${keywords}`.toLocaleLowerCase().includes(normalizedQuery));
  }, [query]);

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      const opensPalette = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      if (opensPalette) {
        event.preventDefault();
        if (isOpen) {
          setIsOpen(false);
          return;
        }
        previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setQuery('');
        setActiveIndex(0);
        setIsOpen(true);
        return;
      }

      if (isOpen && event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      requestAnimationFrame(() => searchRef.current?.focus());
      return;
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      previousFocusRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => setActiveIndex(0), [query]);

  const runCommand = (command: DesktopCommand) => {
    onNavigate(command.id);
    setIsOpen(false);
  };

  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!commands.length) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((current) => (current + step + commands.length) % commands.length);
      return;
    }

    if (event.key === 'Enter' && commands[activeIndex]) {
      event.preventDefault();
      runCommand(commands[activeIndex]);
      return;
    }

    if (event.key === 'Tab') {
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>('input:not(:disabled), button:not(:disabled)');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <>
      <button
        className="desktop-command-palette-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls="desktop-command-palette"
        aria-keyshortcuts="Control+K Meta+K"
        aria-label="Search screens"
        title="Search screens (Ctrl+K)"
        onClick={(event) => {
          previousFocusRef.current = event.currentTarget;
          setQuery('');
          setActiveIndex(0);
          setIsOpen(true);
        }}
      >
        <HugeiconsIcon icon={Search01Icon} size={22} aria-hidden />
        <span>Search</span>
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>

      {isOpen ? (
        <div className="desktop-command-palette-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setIsOpen(false);
        }}>
          <div
            ref={dialogRef}
            className="desktop-command-palette"
            id="desktop-command-palette"
            role="dialog"
            aria-modal="true"
            aria-labelledby="desktop-command-palette-title"
            onKeyDown={handleDialogKeyDown}
          >
            <header className="desktop-command-palette-heading">
              <div>
                <h2 id="desktop-command-palette-title">Command palette</h2>
              </div>
              <button className="icon-button" type="button" aria-label="Close command palette" onClick={() => setIsOpen(false)}><HugeiconsIcon icon={Cancel01Icon} size={20} aria-hidden /></button>
            </header>
            <label className="desktop-command-palette-search-label" htmlFor="desktop-command-search">Search screens</label>
            <input
              ref={searchRef}
              id="desktop-command-search"
              type="search"
              role="combobox"
              placeholder="Rooms, messages, settings…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-autocomplete="list"
              aria-expanded="true"
              aria-controls="desktop-command-results"
              aria-activedescendant={commands[activeIndex] ? `desktop-command-option-${commands[activeIndex].id}` : undefined}
              aria-describedby="desktop-command-palette-help"
            />
            <p className="desktop-command-palette-help" id="desktop-command-palette-help">Use ↑ and ↓ to choose, Enter to open, or Esc to close.</p>
            <ul className="desktop-command-palette-results" id="desktop-command-results" role="listbox" aria-label="Available screens">
              {commands.map((command, index) => (
                <li
                  key={command.id}
                  id={`desktop-command-option-${command.id}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={`desktop-command-palette-option${index === activeIndex ? ' is-active' : ''}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => runCommand(command)}
                >
                  <span>{command.label}</span>
                  {index === activeIndex ? <kbd aria-hidden="true">Enter</kbd> : null}
                </li>
              ))}
            </ul>
            {commands.length === 0 ? <p className="desktop-command-palette-empty" role="status">No screens match “{query}”.</p> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
