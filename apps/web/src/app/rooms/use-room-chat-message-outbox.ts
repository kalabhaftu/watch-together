'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { authRequest, AuthRequestError, readPublicUser } from '../auth-client';
import { RoomRequestError, roomRequest } from '../room-request';
import { readCreatedMessage, type ChatMessage } from './[id]/room-chat-contracts';
import { useAutoDismiss } from './[id]/use-auto-dismiss';
import type { MessageAttachment } from '../../../../../packages/contracts/message-attachments';
import { discardMessageAttachment } from '../message-attachments/message-attachment-client';
import { isTransientIdentityError, useOutboxIdentityRetry } from '../use-outbox-identity-retry';
import {
  enqueueRoomMessage,
  listRoomOutboxItems,
  removeRoomOutboxItem,
  updateRoomOutboxItem,
  type RoomMessageOutboxItem,
} from './room-message-outbox';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_AUTOMATIC_ATTEMPTS = 8;
const MAX_RETRY_DELAY_MS = 5 * 60_000;

type IdentityState = 'checking' | 'ready' | 'signed-out' | 'unavailable';

function retryDelay(attemptCount: number): number {
  return Math.min(MAX_RETRY_DELAY_MS, 2_000 * 2 ** Math.min(attemptCount - 1, 8));
}

function pageIsHidden(): boolean {
  return document.visibilityState === 'hidden';
}

function isRetryable(error: unknown): error is RoomRequestError {
  return error instanceof RoomRequestError && (
    error.status === 0 || error.status === 408 || error.status === 425 || error.status === 429 || error.status >= 500
  );
}

export function useRoomChatMessageOutbox({
  roomId,
  sendingAllowed,
  onPermissionDenied,
  onMessageCreated,
  refresh,
}: {
  roomId: string;
  sendingAllowed: boolean;
  onPermissionDenied(): void;
  onMessageCreated(message: ChatMessage): void;
  refresh(): Promise<void>;
}) {
  const [items, setItems] = useState<RoomMessageOutboxItem[]>([]);
  const [sendingIds, setSendingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [identityState, setIdentityState] = useState<IdentityState>('checking');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  useAutoDismiss(message, () => setMessage(''), 10_000);
  const accountIdRef = useRef<string | null>(null);
  const activeRef = useRef(true);
  const flushingRef = useRef(false);
  const rerunFlushRef = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const retryIdentityRef = useRef<() => void>(() => {});
  const identityRetry = useOutboxIdentityRetry(roomId, retryIdentityRef);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacksRef = useRef({ onMessageCreated, refresh, onPermissionDenied });
  callbacksRef.current = { onMessageCreated, refresh, onPermissionDenied };
  const sendingAllowedRef = useRef(sendingAllowed);
  sendingAllowedRef.current = sendingAllowed;

  const loadItems = useCallback(async (accountId: string) => {
    const next = await listRoomOutboxItems(accountId, roomId);
    if (activeRef.current && accountIdRef.current === accountId) setItems(next);
    return next;
  }, [roomId]);

  const verifyAccount = useCallback(async (): Promise<string | null> => {
    try {
      const payload = await authRequest('me', 'GET');
      const user = readPublicUser(payload);
      if (!user || !UUID_PATTERN.test(user.id)) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      const accountId = user.id.toLowerCase();
      identityRetry.reset();
      accountIdRef.current = accountId;
      if (activeRef.current) {
        setAccountId(accountId);
        setIdentityState('ready');
        setMessage('');
      }
      try {
        await loadItems(accountId);
      } catch {
        if (activeRef.current) setMessage('Offline messages could not be read from this browser. Keep unsent messages copied before leaving this page.');
        return null;
      }
      return accountId;
    } catch (error) {
      if (isTransientIdentityError(error)) identityRetry.schedule();
      if (error instanceof AuthRequestError && error.status === 401) {
        identityRetry.reset();
        accountIdRef.current = null;
        if (activeRef.current) {
          setAccountId(null);
          setIdentityState('signed-out');
          setItems([]);
          setMessage('Your sign-in expired.');
        }
        return null;
      }
      const cachedAccountId = error instanceof AuthRequestError && error.status === 0 ? accountIdRef.current : null;
      if (cachedAccountId) return cachedAccountId;
      if (activeRef.current) {
        setIdentityState('unavailable');
        setItems([]);
        setMessage('Reconnect once to verify your account before queuing messages.');
      }
      return null;
    }
  }, [loadItems, identityRetry.reset, identityRetry.schedule]);
  retryIdentityRef.current = () => {
    void verifyAccount().then((accountId) => { if (accountId) void flushRef.current(); });
  };

  const flush = useCallback(async () => {
    if (!activeRef.current || !navigator.onLine || pageIsHidden()) return;
    if (flushingRef.current) {
      rerunFlushRef.current = true;
      return;
    }
    flushingRef.current = true;
    try {
      const accountId = await verifyAccount();
      if (!accountId || !activeRef.current) return;
      const pending = await loadItems(accountId);
      for (const item of pending) {
        if (!activeRef.current || !navigator.onLine || pageIsHidden() || !sendingAllowedRef.current) return;
        if (item.state === 'failed') continue;
        if (item.nextAttemptAt > Date.now()) {
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => { void flushRef.current(); }, item.nextAttemptAt - Date.now());
          return;
        }

        if (activeRef.current) setSendingIds((current) => new Set(current).add(item.clientMessageId));
        try {
          const response = await roomRequest(
            `/api/rooms/${encodeURIComponent(roomId)}/messages`,
            'POST',
            {
              content: item.content,
              clientMessageId: item.clientMessageId,
              expectedAccountId: item.accountId,
              ...(item.replyToMessageId ? { replyToMessageId: item.replyToMessageId } : {}),
              ...(item.attachments.length > 0 ? { attachmentIds: item.attachments.map((attachment) => attachment.id) } : {}),
              ...(item.includePlaybackTime ? { includePlaybackTime: true } : {}),
            },
          );
          const created = readCreatedMessage(response, roomId);
          if (!created) throw new RoomRequestError('The chat service returned an unexpected response.', 502);
          await removeRoomOutboxItem(item.clientMessageId);
          if (activeRef.current) {
            setItems((current) => current.filter((candidate) => candidate.clientMessageId !== item.clientMessageId));
            callbacksRef.current.onMessageCreated(created);
            void callbacksRef.current.refresh();
          }
        } catch (error) {
          if (error instanceof RoomRequestError && error.status === 403) callbacksRef.current.onPermissionDenied();
          if (error instanceof RoomRequestError && error.status === 401) {
            accountIdRef.current = null;
            if (activeRef.current) {
              setAccountId(null);
              setIdentityState('signed-out');
              setItems([]);
              setMessage('Your sign-in expired.');
            }
            return;
          }
          const retryable = isRetryable(error);
          const attemptCount = retryable ? item.attemptCount + 1 : item.attemptCount;
          const state = !retryable || attemptCount >= MAX_AUTOMATIC_ATTEMPTS ? 'failed' : 'queued';
          const updated: RoomMessageOutboxItem = {
            ...item,
            attemptCount,
            nextAttemptAt: state === 'queued' ? Date.now() + retryDelay(attemptCount) : 0,
            state,
            lastError: error instanceof Error ? error.message : 'This message could not be sent.',
          };
          await updateRoomOutboxItem(updated);
          if (activeRef.current) {
            setItems((current) => current.map((candidate) => candidate.clientMessageId === item.clientMessageId ? updated : candidate));
          }
          if (error instanceof RoomRequestError && error.status === 403) return;
          if (state === 'failed') continue;
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => { void flushRef.current(); }, updated.nextAttemptAt - Date.now());
          return;
        } finally {
          if (activeRef.current) {
            setSendingIds((current) => {
              const next = new Set(current);
              next.delete(item.clientMessageId);
              return next;
            });
          }
        }
      }
    } catch {
      if (activeRef.current) setMessage('Offline messages could not be read or updated in this browser.');
    } finally {
      flushingRef.current = false;
      if (rerunFlushRef.current && activeRef.current) {
        rerunFlushRef.current = false;
        queueMicrotask(() => { void flushRef.current(); });
      }
    }
  }, [loadItems, roomId, verifyAccount]);
  flushRef.current = flush;

  useEffect(() => {
    activeRef.current = true;
    const start = () => { void flush(); };
    const onVisibilityChange = () => { if (document.visibilityState === 'visible') start(); };
    window.addEventListener('online', start);
    document.addEventListener('visibilitychange', onVisibilityChange);
    start();
    return () => {
      activeRef.current = false;
      window.removeEventListener('online', start);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [flush]);

  useEffect(() => {
    if (sendingAllowed) void flush();
  }, [flush, sendingAllowed]);

  const enqueue = useCallback(async (
    content: string,
    replyToMessageId?: string,
    attachments: readonly MessageAttachment[] = [],
    includePlaybackTime = false,
  ) => {
    if (!sendingAllowedRef.current) throw new Error('Room chat is currently disabled.');
    let accountId = accountIdRef.current;
    if (navigator.onLine || !accountId) accountId = await verifyAccount();
    if (!accountId) throw new Error('Reconnect once to verify your account before queuing messages.');
    if (!sendingAllowedRef.current) throw new Error('Room chat is currently disabled.');
    const item = await enqueueRoomMessage({
      accountId,
      roomId,
      clientMessageId: crypto.randomUUID(),
      content,
      replyToMessageId: replyToMessageId?.toLowerCase() ?? null,
      attachments: [...attachments],
      ...(includePlaybackTime ? { includePlaybackTime: true } : {}),
      createdAt: new Date().toISOString(),
    });
    if (activeRef.current) setItems((current) => [...current, item].sort((left, right) => left.createdAt.localeCompare(right.createdAt)));
    void flush();
  }, [flush, roomId, verifyAccount]);

  const retry = useCallback(async (clientMessageId: string) => {
    if (!sendingAllowedRef.current) return;
    const item = items.find((candidate) => candidate.clientMessageId === clientMessageId);
    if (!item || item.state !== 'failed' || accountIdRef.current !== item.accountId) return;
    const updated = { ...item, attemptCount: 0, nextAttemptAt: 0, state: 'queued' as const, lastError: null };
    await updateRoomOutboxItem(updated);
    setItems((current) => current.map((candidate) => candidate.clientMessageId === clientMessageId ? updated : candidate));
    void flush();
  }, [flush, items]);

  const remove = useCallback(async (clientMessageId: string) => {
    const item = items.find((candidate) => candidate.clientMessageId === clientMessageId);
    if (!item || sendingIds.has(clientMessageId) || accountIdRef.current !== item.accountId) return;
    await removeRoomOutboxItem(clientMessageId);
    setItems((current) => current.filter((candidate) => candidate.clientMessageId !== clientMessageId));
    void Promise.allSettled(item.attachments.map((attachment) => discardMessageAttachment(attachment.id)));
  }, [items, sendingIds]);

  return {
    items,
    sendingIds,
    accountId,
    message,
    signedOut: identityState === 'signed-out',
    enqueue,
    retry,
    remove,
  };
}
