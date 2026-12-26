import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../packages/contracts/room-messages';
import type { MessageAttachment } from '../../../packages/contracts/message-attachments';
import { readableRoomMessageError } from './desktop-room-message-utils';

export function useDesktopRoomChatSend({
  accountId,
  roomId,
  disabled,
  setError,
  onQueueMessage,
  hasAttachments,
  uploadAttachments,
  clearAttachments,
}: {
  accountId: string;
  roomId: string;
  disabled: boolean;
  setError(message: string): void;
  onQueueMessage(content: string, roomId: string, accountId: string, replyToMessageId?: string, attachments?: readonly MessageAttachment[]): Promise<void>;
  hasAttachments: boolean;
  uploadAttachments(): Promise<MessageAttachment[]>;
  clearAttachments(): void;
}) {
  const [draft, setDraft] = useState('');
  const [queueing, setQueueing] = useState(false);
  const sendingScopeRef = useRef<string | null>(null);
  const requestRevisionRef = useRef(0);
  const currentRoomIdRef = useRef(roomId);
  const currentAccountIdRef = useRef(accountId);
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  currentRoomIdRef.current = roomId;
  currentAccountIdRef.current = accountId;

  useEffect(() => {
    requestRevisionRef.current += 1;
    sendingScopeRef.current = null;
    setQueueing(false);
    setDraft('');
  }, [accountId, roomId]);

  const sendMessage = useCallback(async (event: FormEvent<HTMLFormElement>, replyToMessageId?: string): Promise<boolean> => {
    event.preventDefault();
    const content = draft;
    const characterCount = Array.from(content).length;
    const targetRoomId = roomId;
    const targetAccountId = accountId;
    const targetScope = `${targetAccountId.toLowerCase()}:${targetRoomId.toLowerCase()}`;
    if (disabled || (!content.trim() && !hasAttachments) || characterCount > MAX_ROOM_MESSAGE_LENGTH || content.includes('\0') ||
      sendingScopeRef.current === targetScope
    ) {
      if (!disabled && !content.trim() && !hasAttachments) setError('Write a message or attach at least one file.');
      else if (!disabled && (characterCount > MAX_ROOM_MESSAGE_LENGTH || content.includes('\0'))) setError('Write a valid message before sending.');
      return false;
    }

    const requestRevision = ++requestRevisionRef.current;
    sendingScopeRef.current = targetScope;
    setQueueing(true);
    setError('');
    try {
      const attachments = await uploadAttachments();
      if (disabledRef.current || currentRoomIdRef.current !== targetRoomId || currentAccountIdRef.current !== targetAccountId) return false;
      if (!content.trim() && attachments.length === 0) {
        setError('Write a message or attach at least one file.');
        return false;
      }
      const messageContent = content.trim().length > 0 ? content : '';
      await onQueueMessage(messageContent, targetRoomId, targetAccountId, replyToMessageId, attachments);
      clearAttachments();
      if (
        currentRoomIdRef.current !== targetRoomId || currentAccountIdRef.current !== targetAccountId ||
        requestRevisionRef.current !== requestRevision
      ) return false;
      setDraft('');
      setError('');
      return true;
    } catch (cause) {
      if (
        currentRoomIdRef.current === targetRoomId && currentAccountIdRef.current === targetAccountId &&
        requestRevisionRef.current === requestRevision
      ) setError(readableRoomMessageError(cause));
      return false;
    } finally {
      if (requestRevisionRef.current === requestRevision) {
        sendingScopeRef.current = null;
        setQueueing(false);
      }
    }
  }, [accountId, clearAttachments, disabled, draft, hasAttachments, onQueueMessage, roomId, setError, uploadAttachments]);

  const count = Array.from(draft).length;
  return { draft, setDraft, queueing, count, sendMessage };
}
