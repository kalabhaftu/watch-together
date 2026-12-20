'use client';

import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react';
import { MAX_DIRECT_MESSAGE_LENGTH, type DirectMessage } from '../../../../../packages/contracts/direct-messages';
import {
  MAX_MESSAGE_ATTACHMENT_BYTES,
  MAX_MESSAGE_ATTACHMENTS,
  type MessageAttachment,
} from '../../../../../packages/contracts/message-attachments';
import { discardMessageAttachment, uploadMessageAttachment } from '../message-attachments/message-attachment-client';

export type DirectMessageDraftAttachment = {
  key: string;
  file: File;
  uploaded: MessageAttachment | null;
};

export function useDirectMessageCompose({
  conversationId,
  messages,
  disabled,
  enqueue,
  setFeedback,
}: {
  conversationId: string | null;
  messages: readonly DirectMessage[];
  disabled: boolean;
  enqueue(content: string, replyToMessageId?: string, attachments?: readonly MessageAttachment[]): Promise<void>;
  setFeedback(message: string): void;
}) {
  const [drafts, setDrafts] = useState(() => new Map<string, string>());
  const draft = conversationId ? (drafts.get(conversationId) ?? '') : '';
  const [queueing, setQueueing] = useState(false);
  const [attachmentDraftState, setAttachmentDraftState] = useState<{
    conversationId: string | null;
    attachments: DirectMessageDraftAttachment[];
  }>({ conversationId, attachments: [] });
  const selectedAttachments =
    attachmentDraftState.conversationId === conversationId ? attachmentDraftState.attachments : [];
  const [replySelection, setReplySelection] = useState<{ conversationId: string; messageId: string } | null>(null);
  const replyTarget =
    replySelection?.conversationId === conversationId
      ? (messages.find((message) => message.id === replySelection.messageId && message.deletedAt === null) ?? null)
      : null;
  const replyTargetId = replyTarget?.id;

  const onFilesSelected = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.value = '';
      const available = MAX_MESSAGE_ATTACHMENTS - selectedAttachments.length;
      const next: DirectMessageDraftAttachment[] = [];
      for (const file of files) {
        if (selectedAttachments.length + next.length >= MAX_MESSAGE_ATTACHMENTS) {
          setFeedback(`You can attach up to ${MAX_MESSAGE_ATTACHMENTS} files to one message.`);
          break;
        }
        if (file.size < 1 || file.size > MAX_MESSAGE_ATTACHMENT_BYTES) {
          setFeedback(`${file.name} must be between 1 byte and 4 MiB.`);
          continue;
        }
        next.push({ key: crypto.randomUUID(), file, uploaded: null });
      }
      if (next.length > 0) {
        const abandonedUploads =
          attachmentDraftState.conversationId !== conversationId
            ? attachmentDraftState.attachments.flatMap((attachment) =>
                attachment.uploaded ? [attachment.uploaded.id] : [],
              )
            : [];
        if (abandonedUploads.length > 0) {
          void Promise.allSettled(abandonedUploads.map(discardMessageAttachment));
        }
        setAttachmentDraftState((current) => {
          const existing = current.conversationId === conversationId ? current.attachments : [];
          return { conversationId, attachments: [...existing, ...next].slice(0, MAX_MESSAGE_ATTACHMENTS) };
        });
        if (next.length === files.length && files.length <= available) setFeedback('');
      }
    },
    [attachmentDraftState, conversationId, selectedAttachments.length, setFeedback],
  );

  const removeSelectedAttachment = useCallback(
    (key: string) => {
      if (!queueing) {
        const selected = selectedAttachments.find((attachment) => attachment.key === key);
        setAttachmentDraftState((current) =>
          current.conversationId === conversationId
            ? { ...current, attachments: current.attachments.filter((attachment) => attachment.key !== key) }
            : current,
        );
        if (selected?.uploaded) {
          void discardMessageAttachment(selected.uploaded.id).catch((error: unknown) => {
            setFeedback(error instanceof Error ? error.message : 'The unused attachment will expire automatically.');
          });
        }
      }
    },
    [conversationId, queueing, selectedAttachments, setFeedback],
  );

  const onDraftChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => {
      if (!conversationId) return;
      const value = event.currentTarget.value;
      if (value.includes('\u0000')) {
        setFeedback('Messages cannot contain NUL characters.');
        return;
      }
      setFeedback('');
      const chars = Array.from(value);
      const text =
        chars.length > MAX_DIRECT_MESSAGE_LENGTH ? chars.slice(0, MAX_DIRECT_MESSAGE_LENGTH).join('') : value;
      setDrafts((current) => {
        const next = new Map(current);
        if (text) next.set(conversationId, text);
        else next.delete(conversationId);
        return next;
      });
    },
    [conversationId, setFeedback],
  );

  const sendMessage = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const content = draft.trim();
      if (queueing || disabled) return;
      if (!content && selectedAttachments.length === 0) {
        setFeedback('Write a message or attach at least one file.');
        return;
      }
      if (content.includes('\u0000')) return;
      if (!conversationId) {
        setFeedback('Choose a conversation before attaching files.');
        return;
      }
      setQueueing(true);
      setFeedback('');
      try {
        const readyAttachments = [...selectedAttachments];
        for (let index = 0; index < readyAttachments.length; index += 1) {
          const draftAttachment = readyAttachments[index]!;
          if (draftAttachment.uploaded) continue;
          setFeedback(`Uploading attachment ${index + 1} of ${readyAttachments.length}…`);
          const uploaded = await uploadMessageAttachment(
            { kind: 'conversation', id: conversationId },
            draftAttachment.file,
          );
          readyAttachments[index] = { ...draftAttachment, uploaded };
          setAttachmentDraftState((current) =>
            current.conversationId === conversationId
              ? {
                  ...current,
                  attachments: current.attachments.map((attachment) =>
                    attachment.key === draftAttachment.key ? { ...attachment, uploaded } : attachment,
                  ),
                }
              : current,
          );
        }
        const attachments = readyAttachments.flatMap((attachment) =>
          attachment.uploaded ? [attachment.uploaded] : [],
        );
        setFeedback('Queueing message…');
        await enqueue(content, replyTargetId, attachments);
        setDrafts((current) => {
          if (current.get(conversationId) !== draft) return current;
          const next = new Map(current);
          next.delete(conversationId);
          return next;
        });
        setAttachmentDraftState((current) =>
          current.conversationId === conversationId ? { ...current, attachments: [] } : current,
        );
        setReplySelection((current) => (current?.conversationId === conversationId ? null : current));
      } catch (error) {
        setFeedback(error instanceof Error ? error.message : 'Message could not be queued. Try again.');
      } finally {
        setQueueing(false);
      }
    },
    [conversationId, disabled, draft, enqueue, queueing, replyTargetId, selectedAttachments, setFeedback],
  );

  const startReply = useCallback(
    (message: DirectMessage) => {
      if (!disabled && conversationId && !message.deletedAt && message.conversationId === conversationId) {
        setReplySelection({ conversationId, messageId: message.id });
      }
    },
    [conversationId, disabled],
  );

  const cancelReply = useCallback(() => setReplySelection(null), []);

  return {
    draft,
    queueing,
    replyTarget,
    selectedAttachments,
    startReply,
    cancelReply,
    onDraftChange,
    onFilesSelected,
    removeSelectedAttachment,
    sendMessage,
  };
}
