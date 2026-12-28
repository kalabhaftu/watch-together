'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { authRequest, AuthRequestError, readPublicUser } from '../auth-client';
import {
  isDirectMessageUserId,
  readCreatedMessage,
  type DirectMessage,
} from '../../../../../packages/contracts/direct-messages';
import type { MessageAttachment } from '../../../../../packages/contracts/message-attachments';
import { discardMessageAttachment } from '../message-attachments/message-attachment-client';
import { isTransientIdentityError, useOutboxIdentityRetry } from '../use-outbox-identity-retry';
import { DirectMessagesError, directMessagesRequest } from './messages-client';
import {
  enqueueDirectMessage,
  listDirectMessageOutbox,
  removeDirectMessageOutboxItem,
  updateDirectMessageOutboxItem,
  type DirectMessageOutboxItem,
} from './direct-message-outbox';

const MAX_AUTOMATIC_ATTEMPTS = 8;
const MAX_RETRY_DELAY_MS = 5 * 60_000;

type IdentityState = 'checking' | 'ready' | 'signed-out' | 'unavailable';

function retryDelay(attemptCount: number): number {
  return Math.min(MAX_RETRY_DELAY_MS, 2_000 * 2 ** Math.min(attemptCount - 1, 8));
}

function pageIsHidden(): boolean {
  return document.visibilityState === 'hidden';
}

function isRetryable(error: unknown): error is DirectMessagesError {
  return error instanceof DirectMessagesError && (
    error.status === 0 || error.status === 408 || error.status === 425 || error.status === 429 || error.status >= 500
  );
}

export function useDirectMessageOutbox({
  conversationId,
  disabled,
  onMessageCreated,
  refreshConversations,
}: {
  conversationId: string | null;
  disabled: boolean;
  onMessageCreated(message: DirectMessage): void;
  refreshConversations(): Promise<boolean>;
}) {
  const [items, setItems] = useState<DirectMessageOutboxItem[]>([]);
  const [sendingIds, setSendingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [identityState, setIdentityState] = useState<IdentityState>('checking');
  const [message, setMessage] = useState('');
  const accountIdRef = useRef<string | null>(null);
  const conversationIdRef = useRef(conversationId);
  const activeRef = useRef(true);
  const flushingRef = useRef(false);
  const rerunFlushRef = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const retryIdentityRef = useRef<() => void>(() => {});
  const identityRetry = useOutboxIdentityRetry(conversationId, retryIdentityRef);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacksRef = useRef({ onMessageCreated, refreshConversations });
  conversationIdRef.current = conversationId;
  callbacksRef.current = { onMessageCreated, refreshConversations };

  const loadItems = useCallback(async (accountId: string): Promise<DirectMessageOutboxItem[]> => {
    if (!conversationId) return [];
    const next = await listDirectMessageOutbox(accountId, conversationId);
    if (activeRef.current && accountIdRef.current === accountId && conversationIdRef.current === conversationId) setItems(next);
    return next;
  }, [conversationId]);

  const verifyAccount = useCallback(async (): Promise<string | null> => {
    try {
      const payload = await authRequest('me', 'GET');
      const user = readPublicUser(payload);
      if (!user || !isDirectMessageUserId(user.id)) throw new AuthRequestError('The account service returned an unexpected response.', 502);
      const accountId = user.id.toLowerCase();
      identityRetry.reset();
      accountIdRef.current = accountId;
      if (activeRef.current) {
        setIdentityState('ready');
        setMessage('');
      }
      if (conversationId) {
        try {
          await loadItems(accountId);
        } catch {
          if (activeRef.current && conversationIdRef.current === conversationId) {
            setMessage('Offline messages could not be read in this browser. Keep unsent messages copied before leaving this page.');
          }
          return null;
        }
      }
      return accountId;
    } catch (error) {
      if (isTransientIdentityError(error)) identityRetry.schedule();
      if (error instanceof AuthRequestError && error.status === 401) {
        identityRetry.reset();
        accountIdRef.current = null;
        if (activeRef.current) {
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
  }, [conversationId, loadItems, identityRetry.reset, identityRetry.schedule]);
  retryIdentityRef.current = () => {
    void verifyAccount().then((accountId) => { if (accountId) void flushRef.current(); });
  };

  const flush = useCallback(async () => {
    if (disabled || !activeRef.current || !conversationId || !navigator.onLine || pageIsHidden()) return;
    if (flushingRef.current) {
      rerunFlushRef.current = true;
      return;
    }
    flushingRef.current = true;
    try {
      const accountId = await verifyAccount();
      if (!accountId || !activeRef.current || conversationIdRef.current !== conversationId) return;
      const pending = await loadItems(accountId);
      for (const item of pending) {
        if (!activeRef.current || conversationIdRef.current !== conversationId || !navigator.onLine || pageIsHidden()) return;
        if (item.state === 'failed') continue;
        if (item.nextAttemptAt > Date.now()) {
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => { void flushRef.current(); }, item.nextAttemptAt - Date.now());
          return;
        }

        if (activeRef.current && conversationIdRef.current === conversationId) {
          setSendingIds((current) => new Set(current).add(item.clientMessageId));
        }
        try {
          const payload = await directMessagesRequest(
            `/api/direct-messages/conversations/${encodeURIComponent(conversationId)}/messages`,
            'POST',
            {
              content: item.content,
              clientMessageId: item.clientMessageId,
              expectedAccountId: item.accountId,
              ...(item.replyToMessageId ? { replyToMessageId: item.replyToMessageId } : {}),
              ...(item.attachments.length > 0 ? { attachmentIds: item.attachments.map((attachment) => attachment.id) } : {}),
            },
          );
          const created = readCreatedMessage(payload, conversationId);
          if (!created) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
          await removeDirectMessageOutboxItem(item.clientMessageId);
          if (activeRef.current && conversationIdRef.current === conversationId) {
            setItems((current) => current.filter((candidate) => candidate.clientMessageId !== item.clientMessageId));
            callbacksRef.current.onMessageCreated(created);
            void callbacksRef.current.refreshConversations();
          }
        } catch (error) {
          if (error instanceof DirectMessagesError && error.status === 401) {
            accountIdRef.current = null;
            if (activeRef.current) {
              setIdentityState('signed-out');
              setItems([]);
              setMessage('Your sign-in expired.');
            }
            return;
          }
          const retryable = isRetryable(error);
          const attemptCount = retryable ? item.attemptCount + 1 : item.attemptCount;
          const state = !retryable || attemptCount >= MAX_AUTOMATIC_ATTEMPTS ? 'failed' : 'queued';
          const updated: DirectMessageOutboxItem = {
            ...item,
            attemptCount,
            nextAttemptAt: state === 'queued' ? Date.now() + retryDelay(attemptCount) : 0,
            state,
            lastError: error instanceof Error ? error.message : 'This message could not be sent.',
          };
          await updateDirectMessageOutboxItem(updated);
          if (activeRef.current && conversationIdRef.current === conversationId) {
            setItems((current) => current.map((candidate) => candidate.clientMessageId === item.clientMessageId ? updated : candidate));
          }
          if (state === 'failed') continue;
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => { void flushRef.current(); }, updated.nextAttemptAt - Date.now());
          return;
        } finally {
          if (activeRef.current && conversationIdRef.current === conversationId) {
            setSendingIds((current) => {
              const next = new Set(current);
              next.delete(item.clientMessageId);
              return next;
            });
          }
        }
      }
    } catch {
      if (activeRef.current && conversationIdRef.current === conversationId) setMessage('Offline messages could not be read or updated in this browser.');
    } finally {
      flushingRef.current = false;
      if (rerunFlushRef.current && activeRef.current) {
        rerunFlushRef.current = false;
        queueMicrotask(() => { void flushRef.current(); });
      }
    }
  }, [conversationId, disabled, loadItems, verifyAccount]);
  flushRef.current = flush;

  useEffect(() => {
    activeRef.current = true;
    setItems([]);
    const start = () => {
      if (disabled) {
        void verifyAccount().then((accountId) => accountId ? loadItems(accountId) : undefined);
      } else {
        void flush();
      }
    };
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
  }, [disabled, flush, loadItems, verifyAccount]);

  const enqueue = useCallback(async (
    content: string,
    replyToMessageId?: string,
    attachments: readonly MessageAttachment[] = [],
  ) => {
    if (disabled) throw new Error('This conversation is read-only.');
    if (!conversationId) throw new Error('Choose a conversation before sending a message.');
    let accountId = accountIdRef.current;
    if (navigator.onLine || !accountId) accountId = await verifyAccount();
    if (!accountId) throw new Error('Reconnect once to verify your account before queuing messages.');
    const item = await enqueueDirectMessage({
      accountId,
      conversationId,
      clientMessageId: crypto.randomUUID(),
      content,
      attachments,
      replyToMessageId: replyToMessageId?.toLowerCase() ?? null,
      createdAt: new Date().toISOString(),
    });
    if (activeRef.current && conversationIdRef.current === conversationId) {
      setItems((current) => [...current, item].sort((left, right) => left.createdAt.localeCompare(right.createdAt)));
    }
    void flush();
  }, [conversationId, disabled, flush, verifyAccount]);

  const retry = useCallback(async (clientMessageId: string) => {
    if (disabled) return;
    const item = items.find((candidate) => candidate.clientMessageId === clientMessageId);
    if (!item || item.state !== 'failed' || accountIdRef.current !== item.accountId) return;
    const updated: DirectMessageOutboxItem = { ...item, attemptCount: 0, nextAttemptAt: 0, state: 'queued', lastError: null };
    try {
      await updateDirectMessageOutboxItem(updated);
      setItems((current) => current.map((candidate) => candidate.clientMessageId === clientMessageId ? updated : candidate));
      void flush();
    } catch {
      setMessage('This queued message could not be updated in browser storage.');
    }
  }, [disabled, flush, items]);

  const remove = useCallback(async (clientMessageId: string) => {
    const item = items.find((candidate) => candidate.clientMessageId === clientMessageId);
    if (!item || sendingIds.has(clientMessageId) || accountIdRef.current !== item.accountId) return;
    try {
      await removeDirectMessageOutboxItem(clientMessageId);
      setItems((current) => current.filter((candidate) => candidate.clientMessageId !== clientMessageId));
      void Promise.allSettled(item.attachments.map((attachment) => discardMessageAttachment(attachment.id)));
    } catch {
      setMessage('This queued message could not be removed from browser storage.');
    }
  }, [items, sendingIds]);

  return {
    items,
    sendingIds,
    message,
    signedOut: identityState === 'signed-out',
    enqueue,
    retry,
    remove,
  };
}
