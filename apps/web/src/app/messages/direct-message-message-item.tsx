'use client';
import { useCallback, useId, useRef, useState, type MouseEvent } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { MoreHorizontalIcon } from '@hugeicons/core-free-icons';

import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import type { useDirectMessageMutations } from './use-direct-message-mutations';
import { formatDirectMessageTime } from './direct-message-format';
import { DirectMessageEditor } from './direct-message-message-actions';
import { DirectMessageContextMenu, type MessageAnchor } from './direct-message-context-menu';
import menuStyles from './direct-message-context-menu.module.css';
import { DirectMessageReplyContext } from './direct-message-reply';
import styles from './direct-message-message-actions.module.css';
import { MessageAttachmentList } from '../message-attachments/message-attachment-list';
import { MessageText } from '../ui/message-text';
import { MessageImagePreviews } from '../ui/message-image-previews';
import { DirectMessageReactions } from './direct-message-reactions';
import type { DirectMessageReactionEmoji, DirectMessageReactionGroup } from '../../../../../packages/contracts/direct-message-reactions';

type Mutations = ReturnType<typeof useDirectMessageMutations>;

export function DirectMessageMessageItem({
  message,
  peerId,
  peerDisplayName,
  peerReadSequence,
  readOnly,
  replyDisabled,
  mutations,
  reactionGroup,
  reactionPending,
  onToggleReaction,
  pinAction,
  onReply,
}: {
  message: DirectMessage;
  peerId: string;
  peerDisplayName: string;
  peerReadSequence: number | null;
  readOnly: boolean;
  replyDisabled: boolean;
  mutations: Mutations;
  reactionGroup: DirectMessageReactionGroup | undefined;
  reactionPending: boolean;
  onToggleReaction(messageId: string, emoji: DirectMessageReactionEmoji, active: boolean): void | Promise<void>;
  pinAction?: { pinned: boolean; disabled: boolean; onToggle(): void };
  onReply(message: DirectMessage): void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const [anchor, setAnchor] = useState<MessageAnchor | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const closeMenu = useCallback(() => {
    setAnchor(null);
    trigger.current?.focus({preventScroll:true});
  }, []);
  const isMine = message.sender.userId !== peerId;
  const isReadByPeer =
    isMine && message.deletedAt === null && peerReadSequence !== null && message.sequence <= peerReadSequence;
  const canEdit = isMine && !readOnly && !mutations.disabled && message.deletedAt === null;
  const busy = mutations.mutatingMessageIds.has(message.id);

  const showActions = !readOnly && !message.deletedAt && !editing && (!replyDisabled || canEdit);
  function openFromTrigger() {
    const rect = trigger.current?.getBoundingClientRect();
    if (rect) setAnchor({x:rect.right,y:rect.bottom + 4,above:rect.top - 4});
  }
  function openFromMessage(event:MouseEvent<HTMLDivElement>) {
    if (!showActions || !(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return;
    if (event.target.closest('a,button,input,textarea,select,video,audio,summary') || !window.getSelection()?.isCollapsed) return;
    event.preventDefault();
    if(event.clientX || event.clientY) setAnchor({x:event.clientX,y:event.clientY});
    else openFromTrigger();
  }
  return (
    <div className={['direct-message-bubble',isMine && 'is-mine',editing && menuStyles.editing].filter(Boolean).join(' ')}
      onContextMenu={openFromMessage}>
      <DirectMessageReplyContext preview={message.replyTo} />
      {message.deletedAt ? (
        <p className={styles.deleted}>Message deleted</p>
      ) : (
        <>
          {editing && canEdit ? <DirectMessageEditor messageId={message.id} content={message.content} busy={busy}
            onEdit={content=>mutations.editMessage(message,content)}
            onClose={()=>{setEditing(false);requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}))}}/> : message.content ? <p><MessageText content={message.content} /></p> : null}
          {!editing && message.content ? <MessageImagePreviews content={message.content} /> : null}
          <MessageAttachmentList attachments={message.attachments} />
        </>
      )}
      {confirmingDelete && message.deletedAt === null ? (
        <div className={styles.deleteConfirmation} role="group" aria-label="Confirm message deletion">
          <span>Delete this message for both people?</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setConfirmingDelete(false);
              requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
            }}
          >
            Keep
          </button>
          <button
            type="button"
            className={styles.remove}
            disabled={busy}
            onClick={() => {
              void mutations.deleteMessage(message).then((deleted) => {
                if (deleted) setConfirmingDelete(false);
              });
            }}
          >
            {busy ? 'Deleting…' : 'Delete message'}
          </button>
        </div>
      ) : null}

      <div className="direct-message-meta">
        <strong className="visually-hidden">{isMine ? 'You' : message.sender.displayName}</strong>
        <time dateTime={message.createdAt}>{formatDirectMessageTime(message.createdAt)}</time>
        {message.editedAt ? <span className={styles.edited}>Edited</span> : null}
        {pinAction?.pinned && !message.deletedAt && <span> Pinned</span>}
        {isMine && message.deletedAt === null ? (
          <span
            className="direct-message-message-status"
            aria-label={isReadByPeer ? `Read by ${peerDisplayName}` : 'Sent'}
          >
            {isReadByPeer ? 'Read' : 'Sent'}
          </span>
        ) : null}

        {showActions && (
          <button className={menuStyles.trigger} ref={trigger} type="button" aria-haspopup="menu" aria-controls={anchor ? menuId : undefined}
            aria-expanded={!!anchor} aria-label="Message actions" title="Message actions"
            onClick={()=>anchor ? closeMenu() : openFromTrigger()}
            onContextMenu={event=>{event.preventDefault();openFromTrigger()}}
            onKeyDown={event=>{
              if(event.key==='ArrowDown'||event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')) {
                event.preventDefault(); openFromTrigger();
              }
            }}>
            <HugeiconsIcon icon={MoreHorizontalIcon} size={18} aria-hidden />
          </button>
        )}
        {showActions && anchor && <DirectMessageContextMenu id={menuId} anchor={anchor} trigger={trigger}
          message={message} canEdit={canEdit} busy={busy} replyDisabled={replyDisabled} pinAction={pinAction} onReply={onReply}
          reactionAction={reactionGroup ? { group: reactionGroup, disabled: readOnly || mutations.disabled || reactionPending,
            onToggle: (emoji, active) => { void onToggleReaction(message.id, emoji, active); } } : undefined}
          onClose={closeMenu} onEdit={()=>setEditing(true)} onDelete={()=>setConfirmingDelete(true)} />}
      </div>
      {!message.deletedAt && reactionGroup ? (
        <DirectMessageReactions group={reactionGroup} pending={reactionPending} disabled={readOnly || mutations.disabled}
          onToggle={onToggleReaction} />
      ) : null}
    </div>
  );
}
