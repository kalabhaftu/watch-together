'use client';

import { useEffect, useRef, useState } from 'react';
import { searchMessageEmoji } from '../../../../../packages/contracts/message-emoji';
import { isExtendedMessageReactionEmoji } from '../../../../../packages/contracts/extended-message-reaction-emoji';
import styles from './message-reaction-picker.module.css';

export function MessageReactionPicker({ disabled, menuItems = false, onSelect }: {
  disabled: boolean; menuItems?: boolean; onSelect(emoji: string): void;
}) {
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, []);
  const matches = searchMessageEmoji(query);
  const custom = query.trim();
  const showCustom = isExtendedMessageReactionEmoji(custom) && !matches.some(({ emoji }) => emoji === custom);
  return <div className={styles.picker} role="group" aria-label="More reactions">
    <input ref={input} type="search" value={query} maxLength={32} placeholder="Search or paste emoji"
      aria-label="Search or paste emoji" onChange={(event) => setQuery(event.currentTarget.value)}
      onKeyDown={(event) => { if (event.key === 'Enter' && showCustom && !disabled) { event.preventDefault(); onSelect(custom); } }} />
    <div className={styles.grid}>
      {showCustom ? <button type="button" role={menuItems ? 'menuitem' : undefined} disabled={disabled} aria-label={`React with ${custom}`}
        onClick={() => onSelect(custom)}>{custom}</button> : null}
      {matches.map(({ emoji, keywords }) => <button type="button" role={menuItems ? 'menuitem' : undefined} key={emoji} disabled={disabled}
        aria-label={`React with ${keywords[0]}`} title={keywords[0]} onClick={() => onSelect(emoji)}>{emoji}</button>)}
    </div>
    {!matches.length && !showCustom ? <p role="status">No matching emoji.</p> : null}
  </div>;
}
