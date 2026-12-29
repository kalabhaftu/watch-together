'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { Delete02Icon, PencilEdit01Icon } from '@hugeicons/core-free-icons';
import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import { DirectMessageReplyButton } from './direct-message-reply';
import { MessageReactionPicker } from '../ui/message-reaction-picker';
import type { DirectMessageReactionGroup } from '../../../../../packages/contracts/direct-message-reactions';
import styles from './direct-message-context-menu.module.css';

export type MessageAnchor = { x: number; y: number; above?: number };

export function DirectMessageContextMenu({
  id, anchor, trigger, message, canEdit, busy, replyDisabled, pinAction, reactionAction, onReply, onClose, onEdit, onDelete,
}: {
  id: string;
  anchor: MessageAnchor;
  trigger: RefObject<HTMLButtonElement | null>;
  message: DirectMessage;
  canEdit: boolean;
  busy: boolean;
  replyDisabled: boolean;
  pinAction?: { pinned: boolean; disabled: boolean; onToggle(): void };
  reactionAction?: { group: DirectMessageReactionGroup; disabled: boolean; onToggle(emoji: string, active: boolean): void };
  onReply(message: DirectMessage): void;
  onClose(): void;
  onEdit(): void;
  onDelete(): void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [showReactions, setShowReactions] = useState(false);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    const right = document.documentElement.clientWidth - 8;
    const bottom = window.innerHeight - 8;
    const x = anchor.above !== undefined || anchor.x + width > right ? anchor.x - width : anchor.x;
    const y = anchor.y + height > bottom ? (anchor.above ?? anchor.y) - height : anchor.y;
    menu.style.left = Math.max(8, Math.min(x, right - width)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, bottom - height)) + 'px';
    (menu.querySelector<HTMLButtonElement>('button:enabled') ?? menu).focus({ preventScroll: true });
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !menu?.contains(event.target) && !trigger.current?.contains(event.target)) onClose();
    }
    function scrolled(event: Event) {
      if (!(event.target instanceof Node) || !menu?.contains(event.target)) onClose();
    }
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('scroll', scrolled, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose, trigger, showReactions]);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Tab' && showReactions) return;
      if (event.key === 'Escape') event.preventDefault();
      onClose();
      return;
    }
    if (event.target instanceof HTMLInputElement) return;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
    const index = items.findIndex(item => item === document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
      (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  }

  return createPortal(
    <div className={styles.menu} id={id} ref={menuRef} role="menu" tabIndex={-1} aria-label="Message actions" onKeyDown={navigate}
      onBlur={(event) => { if (showReactions && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) onClose(); }}>
      {reactionAction ? <>
        <button type="button" role="menuitem" disabled={reactionAction.disabled} aria-expanded={showReactions}
          onClick={() => setShowReactions((open) => !open)}>{showReactions ? 'Close emoji picker' : 'React to message'}</button>
        {showReactions ? <MessageReactionPicker menuItems disabled={reactionAction.disabled} onSelect={(emoji) => {
          const active = reactionAction.group.reactions.find((reaction) => reaction.emoji === emoji)?.reactedByMe ?? false;
          onClose(); reactionAction.onToggle(emoji, !active);
        }} /> : null}
      </> : null}
      <DirectMessageReplyButton message={message} disabled={replyDisabled} onReply={target=>{onClose(); onReply(target);}} />
      {pinAction && <button type="button" role="menuitem" tabIndex={-1} disabled={pinAction.disabled}
        onClick={() => { onClose(); pinAction.onToggle(); }}>
        {pinAction.pinned ? 'Unpin message' : 'Pin message'}
      </button>}
      {canEdit && <>
        <button type="button" role="menuitem" tabIndex={-1} disabled={busy} onClick={()=>{onClose();onEdit();}}>
          <HugeiconsIcon icon={PencilEdit01Icon} size={17} aria-hidden /> Edit
        </button>
        <button type="button" role="menuitem" tabIndex={-1} className={styles.remove} disabled={busy}
          onClick={()=>{onClose();onDelete();}}>
          <HugeiconsIcon icon={Delete02Icon} size={17} aria-hidden /> Delete
        </button>
      </>}
    </div>,
    document.body
  );
}
