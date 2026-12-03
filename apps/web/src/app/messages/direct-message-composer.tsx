'use client';

import type { ChangeEventHandler, FormEventHandler, RefObject } from 'react';
import type { DirectMessageSummary } from '../../../../../packages/contracts/direct-messages';
import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import { DirectMessageReplyComposer } from './direct-message-reply';

export function DirectMessageComposer({
  conversation,
  draft,
  queueing,
  disabled,
  replyTarget,
  onDraftChange,
  onDraftBlur,
  onSubmit,
  onCancelReply,
  draftRef,
}: {
  conversation: DirectMessageSummary;
  draft: string;
  queueing: boolean;
  disabled: boolean;
  replyTarget: DirectMessage | null;
  onDraftChange: ChangeEventHandler<HTMLTextAreaElement>;
  onDraftBlur(): void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onCancelReply(): void;
  draftRef: RefObject<HTMLTextAreaElement | null>;
}) {
  return (
    <form className="direct-message-compose" onSubmit={onSubmit}>
      <DirectMessageReplyComposer target={replyTarget} onCancel={onCancelReply} />
      <label htmlFor="directMessageDraft">Message</label>
      <textarea
        ref={draftRef}
        id="directMessageDraft"
        value={draft}
        onChange={onDraftChange}
        onBlur={onDraftBlur}
        maxLength={4_000}
        rows={3}
        placeholder={conversation.peer.isDeleted ? 'This conversation is read-only' : `Message @${conversation.peer.username}`}
        disabled={queueing || disabled}
      />
      <div className="direct-message-compose-footer">
        <span className="field-hint">Plain text · {Array.from(draft).length}/2,000</span>
        <button className="button-primary" type="submit" disabled={queueing || disabled || draft.trim().length === 0 || draft.includes('\u0000')}>
          {queueing ? 'Queueing…' : 'Send'}
        </button>
      </div>
    </form>
  );
}
