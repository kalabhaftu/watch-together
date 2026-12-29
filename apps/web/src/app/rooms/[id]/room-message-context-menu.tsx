'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Copy01Icon,
  CopyCheckIcon,
  Delete02Icon,
  Flag01Icon,
  PencilEdit01Icon,
  PinIcon,
  PinOffIcon,
  ReplyIcon,
} from '@hugeicons/core-free-icons';
import {
  ROOM_REACTION_EMOJIS,
  type RoomMessageReaction,
  type RoomReactionEmoji,
} from '../../../../../../packages/contracts/room-reactions';
import type { ChatMessage } from './room-chat-contracts';
import type { useRoomMessageActions } from './use-room-message-actions';
import type { useRoomMessagePins } from './use-room-message-pins';
import { MessageReactionPicker } from '../../ui/message-reaction-picker';
import styles from './room-message-context-menu.module.css';

type MessageActions = ReturnType<typeof useRoomMessageActions>;
type MessagePins = ReturnType<typeof useRoomMessagePins>;

export type MessageMenuAnchor = {
  x: number;
  y: number;
  restoreFocus: HTMLElement | null;
  trigger?: { left: number; top: number; right: number; bottom: number };
};

type Placement = {
  left: number;
  top: number;
  originX: number;
  originY: number;
};

type RoomMessageContextMenuProps = {
  message: ChatMessage;
  anchor: MessageMenuAnchor;
  isOwner: boolean;
  canReply: boolean;
  signedOut: boolean;
  accessRevoked: boolean;
  actions: MessageActions;
  pins: MessagePins;
  reactions: readonly RoomMessageReaction[];
  pendingReactions: Readonly<Record<string, boolean>>;
  reactionsDisabled: boolean;
  onToggleReaction(messageId: string, emoji: RoomReactionEmoji): void | Promise<void>;
  onReply(message: ChatMessage): void;
  onReport?: () => void;
  onClose(): void;
};

const VIEWPORT_MARGIN = 8;

function readPortalTarget(): HTMLElement {
  const webkitDocument = document as Document & { webkitFullscreenElement?: Element | null };
  const fullscreenElement = document.fullscreenElement ?? webkitDocument.webkitFullscreenElement;
  return fullscreenElement instanceof HTMLElement ? fullscreenElement : document.body;
}

export function RoomMessageContextMenu({
  message,
  anchor,
  isOwner,
  canReply: chatCanReply,
  signedOut,
  accessRevoked,
  actions,
  pins,
  reactions,
  pendingReactions,
  reactionsDisabled,
  onToggleReaction,
  onReply,
  onReport,
  onClose,
}: RoomMessageContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [copied, setCopied] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    let left = anchor.x;
    let top = anchor.y;
    if (anchor.trigger) {
      left = anchor.trigger.right - width;
      if (top + height > viewportHeight - VIEWPORT_MARGIN) top = anchor.trigger.top - height - 4;
    } else {
      if (left + width > viewportWidth - VIEWPORT_MARGIN) left = anchor.x - width;
      if (top + height > viewportHeight - VIEWPORT_MARGIN) top = anchor.y - height;
    }
    left = Math.max(VIEWPORT_MARGIN, Math.min(left, viewportWidth - width - VIEWPORT_MARGIN));
    top = Math.max(VIEWPORT_MARGIN, Math.min(top, viewportHeight - height - VIEWPORT_MARGIN));
    const originX = anchor.trigger ? anchor.trigger.right - left : anchor.x - left;
    const originY = anchor.trigger ? anchor.trigger.bottom - top : anchor.y - top;
    setPlacement({
      left,
      top,
      originX: Math.min(Math.max(originX, 0), width),
      originY: Math.min(Math.max(originY, 0), height),
    });
  }, [anchor, showReactionPicker]);

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const first = menu.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)');
    first?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target)) return;
      if (anchor.restoreFocus?.contains(target)) return;
      onClose();
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    }
    function handleViewportChange(event: Event) {
      const target = event.target;
      if (target instanceof Node && menuRef.current?.contains(target)) return;
      onClose();
    }
    function handleFullscreenChange() {
      onClose();
    }

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [anchor.restoreFocus, onClose]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    },
    [],
  );

  const handleMenuKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === 'Tab') {
        if (!showReactionPicker) onClose();
        return;
      }
      if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const items = Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)') ?? [],
      );
      if (items.length === 0) return;
      event.preventDefault();
      const currentIndex = items.indexOf(document.activeElement as HTMLElement);
      let nextIndex = currentIndex;
      if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = items.length - 1;
      else {
        const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
        nextIndex = currentIndex < 0 ? 0 : (currentIndex + step + items.length) % items.length;
      }
      items[nextIndex]?.focus({ preventScroll: true });
    },
    [onClose, showReactionPicker],
  );

  const copyMessage = useCallback(async () => {
    if (!message.content || typeof navigator.clipboard?.writeText !== 'function') return;
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard access can be denied; leave the menu available without feedback.
    }
  }, [message.content]);

  const canReply = chatCanReply && !signedOut && !accessRevoked;
  const canEdit = actions.canEdit(message);
  const canDelete = actions.canDelete(message);
  const isPinned = pins.pins.some((pin) => pin.message.id === message.id);
  const pinBusy = pins.pendingMessageId === message.id;
  const pinDisabled = pins.pendingMessageId !== null;

  return createPortal(
    <div
      ref={menuRef}
      className={styles.menu}
      role="menu"
      aria-label={`Message from ${message.sender.displayName}`}
      data-ready={placement ? 'true' : 'false'}
      style={
        {
          left: placement?.left ?? anchor.x,
          top: placement?.top ?? anchor.y,
          visibility: placement ? 'visible' : 'hidden',
          '--menu-origin': placement ? `${placement.originX}px ${placement.originY}px` : '0 0',
        } as CSSProperties
      }
      onKeyDown={handleMenuKeyDown}
      onBlur={(event) => {
        if (showReactionPicker && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) onClose();
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className={styles.reactions} role="group" aria-label="React to message">
        {ROOM_REACTION_EMOJIS.map((emoji) => {
          const reaction = reactions.find((item) => item.emoji === emoji);
          const reactedByMe = reaction?.reactedByMe ?? false;
          const count = reaction?.count ?? 0;
          const pending = Boolean(pendingReactions[`${message.id}:${emoji}`]);
          const disabled = reactionsDisabled || pending;
          return (
            <button
              key={emoji}
              type="button"
              role="menuitemcheckbox"
              className={styles.reaction}
              aria-checked={reactedByMe}
              aria-label={`${reactedByMe ? 'Remove your' : 'Add'} ${emoji} reaction${count ? `, ${count} total` : ''}`}
              disabled={disabled}
              onClick={() => {
                if (!disabled) void onToggleReaction(message.id, emoji);
              }}
            >
              <span aria-hidden="true">{emoji}</span>
            </button>
          );
        })}
      </div>
      <button type="button" role="menuitem" className={styles.item} disabled={reactionsDisabled}
        aria-expanded={showReactionPicker} onClick={() => setShowReactionPicker((open) => !open)}>
        {showReactionPicker ? 'Close emoji picker' : 'More reactions'}
      </button>
      {showReactionPicker ? <MessageReactionPicker disabled={reactionsDisabled} menuItems onSelect={(emoji) => {
        if (!pendingReactions[`${message.id}:${emoji}`]) void onToggleReaction(message.id, emoji);
        onClose();
      }} /> : null}
      <div className={styles.divider} role="separator" />
      <button
        type="button"
        role="menuitem"
        className={styles.item}
        disabled={!canReply}
        onClick={() => {
          onClose();
          onReply(message);
        }}
      >
        <HugeiconsIcon className={styles.itemIcon} icon={ReplyIcon} size={18} aria-hidden />
        Reply
      </button>
      {isOwner ? (
        <button
          type="button"
          role="menuitem"
          className={styles.item}
          disabled={pinDisabled}
          onClick={() => {
            onClose();
            void pins.setPinned(message.id, !isPinned);
          }}
        >
          <HugeiconsIcon className={styles.itemIcon} icon={isPinned ? PinOffIcon : PinIcon} size={18} aria-hidden />
          {pinBusy ? (isPinned ? 'Unpinning…' : 'Pinning…') : isPinned ? 'Unpin message' : 'Pin message'}
        </button>
      ) : null}
      {canEdit ? (
          <button
            type="button"
            role="menuitem"
            className={styles.item}
            onClick={() => {
              onClose();
              actions.startEditing(message);
            }}
          >
            <HugeiconsIcon className={styles.itemIcon} icon={PencilEdit01Icon} size={18} aria-hidden />
            Edit message
          </button>
      ) : null}
      {canDelete ? (
          <button
            type="button"
            role="menuitem"
            className={`${styles.item} ${styles.danger}`}
            onClick={() => {
              onClose();
              actions.requestDelete(message);
            }}
          >
            <HugeiconsIcon className={styles.itemIcon} icon={Delete02Icon} size={18} aria-hidden />
            Delete message
          </button>
      ) : null}
      {onReport ? (
        <button type="button" role="menuitem" className={styles.item} onClick={() => { onClose(); onReport(); }}>
          <HugeiconsIcon className={styles.itemIcon} icon={Flag01Icon} size={18} aria-hidden />
          Report message
        </button>
      ) : null}
      {message.content ? (
        <button type="button" role="menuitem" className={styles.item} onClick={() => void copyMessage()}>
          <HugeiconsIcon
            className={styles.itemIcon}
            icon={copied ? CopyCheckIcon : Copy01Icon}
            size={18}
            aria-hidden
          />
          {copied ? 'Copied' : 'Copy message'}
        </button>
      ) : null}
    </div>,
    readPortalTarget(),
  );
}
