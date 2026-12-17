'use client';

import { useCallback, useState, type ChangeEvent } from 'react';
import {
  MAX_MESSAGE_ATTACHMENT_BYTES,
  MAX_MESSAGE_ATTACHMENTS,
  type MessageAttachment,
} from '../../../../../../packages/contracts/message-attachments';
import { discardMessageAttachment, uploadMessageAttachment } from '../../message-attachments/message-attachment-client';
import type { RoomChatAttachmentDraft } from './room-chat-attachment-types';

export function useRoomChatAttachmentDrafts({
  roomId,
  disabled,
  reportError,
}: {
  roomId: string;
  disabled: boolean;
  reportError(error: unknown, fallback: string): void;
}) {
  const [items, setItems] = useState<RoomChatAttachmentDraft[]>([]);

  const addFiles = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (disabled || selected.length === 0) return;
    if (items.length + selected.length > MAX_MESSAGE_ATTACHMENTS) {
      reportError(new Error('You can attach up to five files to one message.'), 'You can attach up to five files to one message.');
      return;
    }
    const invalid = selected.find((file) => file.size < 1 || file.size > MAX_MESSAGE_ATTACHMENT_BYTES);
    if (invalid) {
      reportError(
        new Error(`${invalid.name} must be between 1 byte and 4 MiB.`),
        'Each attachment must be between 1 byte and 4 MiB.',
      );
      return;
    }
    setItems((current) => [
      ...current,
      ...selected.map((file) => ({ key: crypto.randomUUID(), file, uploaded: null })),
    ]);
  }, [disabled, items.length, reportError]);

  const removeFile = useCallback((key: string) => {
    if (disabled) return;
    const selected = items.find((item) => item.key === key);
    setItems((current) => current.filter((item) => item.key !== key));
    if (selected?.uploaded) {
      void discardMessageAttachment(selected.uploaded.id).catch((error: unknown) => {
        reportError(error, 'This unused attachment will expire automatically if it could not be removed.');
      });
    }
  }, [disabled, items, reportError]);

  const uploadPending = useCallback(async (): Promise<MessageAttachment[]> => {
    let current = [...items];
    for (const item of current) {
      if (item.uploaded) continue;
      const uploaded = await uploadMessageAttachment({ kind: 'room', id: roomId }, item.file);
      current = current.map((candidate) => candidate.key === item.key ? { ...candidate, uploaded } : candidate);
      setItems(current);
    }
    const attachments = current.map((item) => item.uploaded);
    if (attachments.some((attachment) => attachment === null)) {
      throw new Error('One or more attachments could not be uploaded. Try again.');
    }
    return attachments as MessageAttachment[];
  }, [items, roomId]);

  const clear = useCallback(() => setItems([]), []);

  return { items, addFiles, removeFile, uploadPending, clear };
}
