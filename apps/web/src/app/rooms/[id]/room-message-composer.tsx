'use client';

import { SentIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

import type { ChangeEventHandler, FormEventHandler, RefObject } from 'react';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../../../packages/contracts/room-messages';
import type { RoomChatAttachmentDraft } from './room-chat-attachment-types';
import type { ChatMessage } from './room-chat-contracts';
import { RoomChatAttachmentPicker } from './room-chat-attachment-picker';
import { RoomMessageReplyComposer } from './room-message-reply';

export function RoomMessageComposer({
  draft,
  replyTarget,
  attachments,
  sending,
  signedOut,
  accessRevoked,
  draftRef,
  onDraftChange,
  onDraftBlur,
  onSubmit,
  onCancelReply,
  onAttachmentFilesSelected,
  onRemoveAttachment,
}: {
  draft: string;
  replyTarget: ChatMessage | null;
  attachments: readonly RoomChatAttachmentDraft[];
  sending: boolean;
  signedOut: boolean;
  accessRevoked: boolean;
  draftRef: RefObject<HTMLTextAreaElement | null>;
  onDraftChange: ChangeEventHandler<HTMLTextAreaElement>;
  onDraftBlur(): void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onCancelReply(): void;
  onAttachmentFilesSelected: ChangeEventHandler<HTMLInputElement>;
  onRemoveAttachment(key: string): void;
}) {
  const unavailable = sending || signedOut || accessRevoked;
  const remaining = MAX_ROOM_MESSAGE_LENGTH - Array.from(draft).length;
  const canSend = !unavailable && (Boolean(draft.trim()) || attachments.length > 0);
  return (
    <form className="chat-compose" onSubmit={onSubmit}>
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
          onChange={onDraftChange}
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
          disabled={signedOut || accessRevoked}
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
