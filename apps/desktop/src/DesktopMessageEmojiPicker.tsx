import { useId, useRef, useState, type RefObject } from 'react';
import { insertMessageEmoji, searchMessageEmoji } from '../../../packages/contracts/message-emoji';
import './styles/message-emoji-picker.css';

export function DesktopMessageEmojiPicker({
  draft,
  draftRef,
  disabled,
  maxCodePoints,
  onDraftChange,
}: {
  draft: string;
  draftRef: RefObject<HTMLTextAreaElement | null>;
  disabled: boolean;
  maxCodePoints: number;
  onDraftChange(value: string): void;
}) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const results = searchMessageEmoji(query);

  function insert(emoji: string) {
    const input = draftRef.current;
    if (!input || disabled) return;
    const result = insertMessageEmoji(draft, emoji, input.selectionStart, input.selectionEnd, maxCodePoints);
    if (!result) {
      setNotice('The message has reached its character limit.');
      return;
    }
    onDraftChange(result.value);
    setOpen(false);
    setQuery('');
    setNotice('');
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(result.caret, result.caret);
    });
  }

  return (
    <div className="desktop-message-emoji-picker">
      <button
        ref={triggerRef}
        className="text-button"
        type="button"
        aria-expanded={open}
        aria-controls={id}
        disabled={disabled}
        onClick={() => { setOpen((value) => !value); setNotice(''); }}
      >Emoji</button>
      {open && !disabled && (
        <div id={id} className="desktop-message-emoji-panel" onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            triggerRef.current?.focus();
          }
        }}>
          <label htmlFor={`${id}-search`}>Search emoji</label>
          <input id={`${id}-search`} type="search" value={query}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
            onChange={(event) => setQuery(event.currentTarget.value)} />
          <div className="desktop-message-emoji-list" aria-label="Emoji results">
            {results.map(({ emoji, keywords }) => (
              <button key={emoji} type="button" title={keywords.join(', ')}
                aria-label={keywords.join(', ')} onClick={() => insert(emoji)}>{emoji}</button>
            ))}
          </div>
          {results.length === 0 && <p role="status">No matching emoji.</p>}
          {notice && <p role="status">{notice}</p>}
        </div>
      )}
    </div>
  );
}
