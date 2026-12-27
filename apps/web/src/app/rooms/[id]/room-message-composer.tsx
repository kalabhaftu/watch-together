'use client';

import { Clock01Icon, SentIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

import { useState } from 'react';
import type { RoomMember } from '../../room-contracts';
import type { ChangeEventHandler, FormEventHandler, RefObject } from 'react';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../../../packages/contracts/room-messages';
import type { RoomChatAttachmentDraft } from './room-chat-attachment-types';
import type { ChatMessage } from './room-chat-contracts';
import { RoomChatAttachmentPicker } from './room-chat-attachment-picker';
import { RoomMessageReplyComposer } from './room-message-reply';
import { MessageEmojiPicker } from '../../ui/message-emoji-picker';

export function RoomMessageComposer({
  draft,
  mentionMembers,
  playbackAvailable,
  includePlaybackTime,
  onIncludePlaybackTimeChange,
  replyTarget,
  attachments,
  sending,
  signedOut,
  accessRevoked,
  canSend: permissionCanSend,
  permissionsLoaded,
  permissionsUnavailable,
  onRetryPermissions,
  draftRef,
  onDraftChange,
  onDraftBlur,
  onSubmit,
  onCancelReply,
  onAttachmentFilesSelected,
  onRemoveAttachment,
}: {
  draft: string;
  mentionMembers: RoomMember[];
  playbackAvailable: boolean;
  includePlaybackTime: boolean;
  onIncludePlaybackTimeChange(value: boolean): void;
  replyTarget: ChatMessage | null;
  attachments: readonly RoomChatAttachmentDraft[];
  sending: boolean;
  signedOut: boolean;
  accessRevoked: boolean;
  canSend: boolean;
  permissionsLoaded: boolean;
  permissionsUnavailable: boolean;
  onRetryPermissions(): void;
  draftRef: RefObject<HTMLTextAreaElement | null>;
  onDraftChange(value: string): void;
  onDraftBlur(): void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onCancelReply(): void;
  onAttachmentFilesSelected: ChangeEventHandler<HTMLInputElement>;
  onRemoveAttachment(key: string): void;
}) {
  const [cursor, setCursor] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const beforeCursor = cursor === null ? '' : draft.slice(0, cursor);
  const mention = /(?:^|\s)@([a-zA-Z0-9_]*)$/.exec(beforeCursor);
  const suggestions = mention && !dismissed
    ? mentionMembers.filter(member => {
        const query = mention[1].toLowerCase();
        return member.username.toLowerCase().includes(query) || member.displayName.toLowerCase().startsWith(query);
      }).slice(0, 8)
    : [];
  function insertMention(username: string) {
    if (cursor === null || !mention) return;
    const start = cursor - mention[1].length - 1;
    const next = draft.slice(0, start) + '@' + username + ' ' + draft.slice(cursor);
    if (Array.from(next).length > MAX_ROOM_MESSAGE_LENGTH) return;
    const nextCursor = start + username.length + 2;
    onDraftChange(next);
    setDismissed(true);
    requestAnimationFrame(() => {
      draftRef.current?.focus();
      draftRef.current?.setSelectionRange(nextCursor, nextCursor);
    });
  }
  const unavailable = sending || signedOut || accessRevoked || !permissionCanSend;
  const remaining = MAX_ROOM_MESSAGE_LENGTH - Array.from(draft).length;
  const canSend = !unavailable && (Boolean(draft.trim()) || attachments.length > 0);
  return (
    <form className="chat-compose" onSubmit={onSubmit}>
      {!signedOut && !accessRevoked && !permissionCanSend ? (
        <p className="field-hint" role="status">
          {permissionsLoaded ? 'New messages are disabled in this room.' : permissionsUnavailable ? 'Chat permissions are unavailable. ' : 'Checking chat permissions…'}
          {!permissionsLoaded && permissionsUnavailable ? <button className="text-button" type="button" onClick={onRetryPermissions}>Try again</button> : null}
        </p>
      ) : null}
      <RoomMessageReplyComposer target={replyTarget} onCancel={onCancelReply} />
      <div className="chat-input-row">
        <RoomChatAttachmentPicker
          items={attachments}
          disabled={unavailable}
          onFilesSelected={onAttachmentFilesSelected}
          onRemove={onRemoveAttachment}
        />
        <textarea
          ref={draftRef}
          id="roomChatDraft"
          aria-label="Write a message"
          value={draft}
          onChange={(event) => {
            setCursor(event.currentTarget.selectionStart);
            setDismissed(false);
            onDraftChange(event.currentTarget.value);
          }}
          onSelect={(event) => { setCursor(event.currentTarget.selectionStart); }}
          aria-controls={suggestions.length ? 'room-mention-suggestions' : undefined}
          onBlur={onDraftBlur}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && suggestions.length) {
              event.preventDefault(); setDismissed(true); return;
            }
            if (event.key === 'ArrowDown' && suggestions.length) {
              event.preventDefault();
              document.getElementById('room-mention-suggestions')?.querySelector('button')?.focus();
              return;
            }
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229)
              return;
            if (!event.ctrlKey && !event.metaKey && window.matchMedia('(pointer: coarse)').matches) return;
            event.preventDefault();
            if (canSend && !event.repeat) event.currentTarget.form?.requestSubmit();
          }}
          placeholder="Message or @mention"
          rows={1}
          maxLength={MAX_ROOM_MESSAGE_LENGTH * 2}
          disabled={signedOut || accessRevoked || !permissionCanSend}
          readOnly={sending}
        />
        {playbackAvailable && (
          <button type="button" className="chat-timestamp" aria-pressed={includePlaybackTime}
            aria-label="Include room playback time"
            title="Include playback time when delivered, including after a retry"
            disabled={unavailable} onClick={() => onIncludePlaybackTimeChange(!includePlaybackTime)}>
            <HugeiconsIcon icon={Clock01Icon} size={18} aria-hidden />
          </button>
        )}
        <MessageEmojiPicker draft={draft} draftRef={draftRef} maxCodePoints={MAX_ROOM_MESSAGE_LENGTH}
          disabled={unavailable} onChange={onDraftChange} />
        <button
          type="submit"
          className="chat-send"
          title="Send message"
          aria-label={sending ? 'Sending…' : 'Send message'}
          disabled={!canSend}
        >
          <HugeiconsIcon icon={SentIcon} size={18} aria-hidden />
        </button>
      </div>
      {suggestions.length > 0 && <div id="room-mention-suggestions" className="room-mention-suggestions" role="group" aria-label="Mention a room member">
        {suggestions.map(member => <button key={member.userId} type="button"
          onMouseDown={event => event.preventDefault()} onClick={() => insertMention(member.username)}>
          <strong>{member.displayName}</strong> <span>@{member.username}</span>
        </button>)}
      </div>}
      {mention && !dismissed && suggestions.length === 0 && <p className="field-hint" role="status">No matching members are currently visible in the room.</p>}
      {remaining <= 100 && (
        <span className="chat-limit" role="status">
          {remaining === 1 ? '1 character left' : `${remaining} characters left`}
        </span>
      )}
    </form>
  );
}
