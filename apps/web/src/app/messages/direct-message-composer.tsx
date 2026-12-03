'use client';

import type { ChangeEventHandler, FormEventHandler } from 'react';
import type { DirectMessageSummary } from '../../../../../packages/contracts/direct-messages';

export function DirectMessageComposer({
  conversation,
  draft,
  queueing,
  disabled,
  onDraftChange,
  onDraftBlur,
  onSubmit,
}: {
  conversation: DirectMessageSummary;
  draft: string;
  queueing: boolean;
  disabled: boolean;
  onDraftChange: ChangeEventHandler<HTMLTextAreaElement>;
  onDraftBlur(): void;
  onSubmit: FormEventHandler<HTMLFormElement>;
}) {
  return (
    <form className="direct-message-compose" onSubmit={onSubmit}>
      <label htmlFor="directMessageDraft">Message</label>
      <textarea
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
