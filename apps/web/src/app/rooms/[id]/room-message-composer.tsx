'use client';

import { SentIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

import type { ChangeEventHandler, FormEventHandler, RefObject } from 'react';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../../../packages/contracts/room-messages';
import type { RoomChatAttachmentDraft } from './room-chat-attachment-types';
import type { ChatMessage } from './room-chat-contracts';
import { RoomChatAttachmentPicker } from './room-chat-attachment-picker';
import { RoomMessageReplyComposer } from './room-message-reply';
import { MessageEmojiPicker } from '../../ui/message-emoji-picker';

export function RoomMessageComposer({
  draft,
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
      <label className="field-label">
        <input type="checkbox" checked={includePlaybackTime} disabled={unavailable || !playbackAvailable}
          onChange={(event) => onIncludePlaybackTimeChange(event.currentTarget.checked)} />
        Include room playback time
      </label>
      <p className="field-hint">The server records the room time when it accepts the message, including after an offline retry.
        {!playbackAvailable ? ' Load room playback to use this option.' : ''}</p>
      <MessageEmojiPicker draft={draft} draftRef={draftRef} maxCodePoints={MAX_ROOM_MESSAGE_LENGTH}
        disabled={unavailable} onChange={onDraftChange} />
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
          onChange={(event) => onDraftChange(event.currentTarget.value)}
          onBlur={onDraftBlur}
          onKeyDown={(event) => {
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
      {remaining <= 100 && (
        <span className="chat-limit" role="status">
          {remaining === 1 ? '1 character left' : `${remaining} characters left`}
        </span>
      )}
    </form>
  );
}
