'use client';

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
  return (
    <form className="chat-compose" onSubmit={onSubmit}>
      <RoomMessageReplyComposer target={replyTarget} onCancel={onCancelReply} />
      <label className="visually-hidden" htmlFor="roomChatDraft">Write a message</label>
      <textarea
        ref={draftRef}
        id="roomChatDraft"
        value={draft}
        onChange={onDraftChange}
        onBlur={onDraftBlur}
        placeholder="Message the room…"
        rows={2}
        maxLength={4_000}
        disabled={unavailable}
      />
      <p className="chat-mention-hint">Use @username to mention a room member.</p>
      <RoomChatAttachmentPicker
        items={attachments}
        disabled={unavailable}
        onFilesSelected={onAttachmentFilesSelected}
        onRemove={onRemoveAttachment}
      />
      <div className="chat-compose-footer">
        <span className="field-hint">{Array.from(draft).length} / {MAX_ROOM_MESSAGE_LENGTH.toLocaleString()}</span>
        <button
          className="button-primary"
          type="submit"
          disabled={(!draft.trim() && attachments.length === 0) || unavailable}
        >
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
    </form>
  );
}
