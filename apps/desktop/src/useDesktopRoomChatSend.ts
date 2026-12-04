import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_ROOM_MESSAGE_LENGTH } from '../../../packages/contracts/room-messages';
import { readableRoomMessageError } from './desktop-room-message-utils';

export function useDesktopRoomChatSend({
  accountId,
  roomId,
  disabled,
  setError,
  onQueueMessage,
}: {
  accountId: string;
  roomId: string;
  disabled: boolean;
  setError(message: string): void;
  onQueueMessage(content: string, roomId: string, accountId: string, replyToMessageId?: string): Promise<void>;
}) {
  const [draft, setDraft] = useState('');
  const [queueing, setQueueing] = useState(false);
  const sendingScopeRef = useRef<string | null>(null);
  const requestRevisionRef = useRef(0);
  const currentRoomIdRef = useRef(roomId);
  const currentAccountIdRef = useRef(accountId);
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
    if (
      disabled || !content.trim() || characterCount > MAX_ROOM_MESSAGE_LENGTH || content.includes('\0') ||
      sendingScopeRef.current === targetScope
    ) return false;

    const requestRevision = ++requestRevisionRef.current;
    sendingScopeRef.current = targetScope;
    setQueueing(true);
    setError('');
    try {
      await onQueueMessage(content, targetRoomId, targetAccountId, replyToMessageId);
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
  }, [accountId, disabled, draft, onQueueMessage, roomId, setError]);

  const count = Array.from(draft).length;
  const isValidDraft = draft.trim().length > 0 && count <= MAX_ROOM_MESSAGE_LENGTH && !draft.includes('\0');

  return { draft, setDraft, queueing, count, isValidDraft, sendMessage };
}
