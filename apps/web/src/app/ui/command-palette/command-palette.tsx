'use client';

import { HugeiconsIcon } from '@hugeicons/react';
import { Search01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import { useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useCommandPalette } from './use-command-palette';
import './command-palette.css';

function readPortalTarget(): HTMLElement {
  const webkitDocument = document as Document & { webkitFullscreenElement?: Element | null };
  const fullscreenElement = document.fullscreenElement ?? webkitDocument.webkitFullscreenElement;
  return fullscreenElement instanceof HTMLElement ? fullscreenElement : document.body;
}

export function CommandPalette({ variant = 'default' }: { variant?: 'default' | 'icon' } = {}) {
  const iconOnly = variant === 'icon';
  const router = useRouter();
  const navigate = useCallback(
    (command: { href: string }) => {
      router.push(command.href);
    },
    [router],
  );
  const palette = useCommandPalette(navigate);

  return (
    <>
      <button
        ref={palette.triggerRef}
        className={`watch-command-trigger${iconOnly ? ' is-icon' : ''}`}
        type="button"
        aria-label={iconOnly ? 'Search pages' : 'Open command palette'}
        title={iconOnly ? 'Search pages (Ctrl K)' : undefined}
        aria-haspopup="dialog"
        aria-expanded={palette.isOpen}
        aria-controls="watch-command-dialog"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={(event) => palette.openPalette(event.currentTarget)}
      >
        <HugeiconsIcon icon={Search01Icon} size={18} aria-hidden />
        <span className="watch-command-trigger-label">Search pages</span>
        <kbd className="watch-command-trigger-shortcut" aria-hidden="true">
          Ctrl K
        </kbd>
      </button>

      {palette.isOpen && typeof document !== 'undefined'
        ? createPortal(
        <div
          className="watch-command-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) palette.closePalette();
          }}
        >
          <div
            ref={palette.dialogRef}
            className="watch-command-dialog"
            id="watch-command-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="watch-command-title"
            onKeyDown={palette.handleDialogKeyDown}
          >
            <header className="watch-command-heading">
              <div>
                <h2 id="watch-command-title">Go to page</h2>
              </div>
              <button
                className="watch-command-close"
                type="button"
                aria-label="Close command palette"
                onClick={palette.closePalette}
              >
                <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden />
              </button>
            </header>

            <label className="watch-command-label" htmlFor="watch-command-search">
              Search pages
            </label>
            <input
              ref={palette.searchRef}
              className="watch-command-search"
              id="watch-command-search"
              type="search"
              role="combobox"
              value={palette.query}
              placeholder="Rooms, messages, watch history…"
              autoComplete="off"
              aria-autocomplete="list"
              aria-expanded="true"
              aria-controls="watch-command-results"
              aria-activedescendant={palette.activeOptionId}
              aria-describedby="watch-command-help"
              onChange={(event) => palette.updateQuery(event.currentTarget.value)}
            />
            <p className="watch-command-help" id="watch-command-help">
              Use ↑ and ↓ to choose, Enter to open, or Esc to close.
            </p>

            <ul
              className="watch-command-results"
              id="watch-command-results"
              role="listbox"
              aria-label="Available pages"
            >
              {palette.commands.map((command, index) => (
                <li
                  key={command.id}
                  id={`watch-command-option-${command.id}`}
                  className={index === palette.activeIndex ? 'watch-command-option is-active' : 'watch-command-option'}
                  role="option"
                  aria-selected={index === palette.activeIndex}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => palette.setActiveIndex(index)}
                  onClick={() => palette.selectCommand(command)}
                >
                  <span>{command.label}</span>
                  <span className="watch-command-option-route" aria-hidden="true">
                    {command.href}
                  </span>
                </li>
              ))}
            </ul>
            {palette.commands.length === 0 ? (
              <p className="watch-command-empty" role="status">
                No pages match “{palette.query}”. Try another search.
              </p>
            ) : null}
          </div>
        </div>,
        readPortalTarget(),
      )
        : null}
    </>
  );
}
