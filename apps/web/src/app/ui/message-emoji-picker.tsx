'use client';

import { SmileIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { insertMessageEmoji, searchMessageEmoji } from '../../../../../packages/contracts/message-emoji';
import styles from './message-emoji-picker.module.css';

export function MessageEmojiPicker({ draft, draftRef, maxCodePoints, disabled, onChange }: {
  draft: string;
  draftRef: RefObject<HTMLTextAreaElement | null>;
  maxCodePoints: number;
  disabled: boolean;
  onChange(value: string): void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    if (disabled) return close();
    const root = triggerRef.current?.parentElement;
    function dismiss(event: Event) {
      if (!root?.contains(event.target as Node)) close();
    }
    if (window.matchMedia('(pointer: fine)').matches) searchRef.current?.focus({ preventScroll: true });
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open, disabled]);

  function close() {
    setOpen(false);
    setQuery('');
    setMessage('');
  }

  function select(emoji: string) {
    const textarea = draftRef.current;
    if (!textarea || disabled) return;
    const result = insertMessageEmoji(draft, emoji, textarea.selectionStart, textarea.selectionEnd, maxCodePoints);
    if (!result) {
      setMessage('The message is at its character limit.');
      return;
    }
    onChange(result.value);
    close();
    requestAnimationFrame(() => {
      if (draftRef.current !== textarea) return;
      textarea.focus();
      textarea.setSelectionRange(result.caret, result.caret);
    });
  }

  const items = searchMessageEmoji(query);
  return (
    <div className={styles.picker} onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        event.stopPropagation();
        close();
        triggerRef.current?.focus();
      }
    }}>
      <button ref={triggerRef} type="button" className={styles.trigger} disabled={disabled} aria-expanded={open}
        title="Insert emoji" aria-label="Insert emoji" onClick={() => open ? close() : setOpen(true)}>
        <HugeiconsIcon icon={SmileIcon} size={20} aria-hidden />
      </button>
      {open && !disabled && (
        <div className={styles.panel} role="group" aria-label="Emoji picker">
          <input ref={searchRef} type="search" aria-label="Search emoji" placeholder="Search emoji"
            value={query} maxLength={80} onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} />
          <div className={styles.grid}>
            {items.map(({ emoji, keywords }) => (
              <button key={emoji} type="button" title={keywords[0]} aria-label={keywords[0]}
                onClick={() => select(emoji)}>{emoji}</button>
            ))}
          </div>
          {items.length === 0 && <p role="status">No matching emoji.</p>}
          {message && <p role="status">{message}</p>}
        </div>
      )}
    </div>
  );
}
