import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  readCreatedMessage,
  readDirectMessageCreateRequest,
  type DirectMessage,
} from '../../../packages/contracts/direct-messages';
import { readMessageAttachments, type MessageAttachment } from '../../../packages/contracts/message-attachments';
import { readableDirectMessageError } from './desktop-direct-message-utils';
import { discardDesktopMessageAttachment } from './desktop-message-attachment-client';
import {
  enqueueDesktopDirectMessage,
  listDesktopDirectMessageOutbox,
  removeDesktopDirectMessageOutboxItem,
  updateDesktopDirectMessageOutboxItem,
  type DesktopDirectMessageOutboxItem,
} from './desktop-direct-message-outbox';

const MAX_AUTOMATIC_ATTEMPTS = 8;
const MAX_RETRY_DELAY_MS = 5 * 60_000;

function retryDelay(attemptCount: number): number {
  return Math.min(MAX_RETRY_DELAY_MS, 2_000 * 2 ** Math.min(attemptCount - 1, 8));
}

function isRetryable(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as { code?: unknown; status?: unknown };
  return value.code === 'network_error' || value.code === 'request_timeout' ||
    (typeof value.status === 'number' && (
      value.status === 0 || value.status === 408 || value.status === 425 || value.status === 429 || value.status >= 500
    ));
}

function isPageHidden(): boolean {
  return document.visibilityState === 'hidden';
}

export function useDesktopDirectMessageOutbox({
  accountId,
  conversationId,
  disabled,
  onMessageCreated,
}: {
  accountId: string;
  conversationId: string | null;
  disabled: boolean;
  onMessageCreated(message: DirectMessage): void;
}) {
  const [items, setItems] = useState<DesktopDirectMessageOutboxItem[]>([]);
  const [sendingIds, setSendingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [storageMessage, setStorageMessage] = useState('');
  const accountIdRef = useRef(accountId);
  const conversationIdRef = useRef(conversationId);
  const activeRef = useRef(true);
  const flushingRef = useRef(false);
  const rerunFlushRef = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onMessageCreatedRef = useRef(onMessageCreated);
  accountIdRef.current = accountId;
  conversationIdRef.current = conversationId;
  onMessageCreatedRef.current = onMessageCreated;

  const loadItems = useCallback(async (): Promise<DesktopDirectMessageOutboxItem[]> => {
    if (!conversationId) return [];
    const next = await listDesktopDirectMessageOutbox(accountId, conversationId);
    if (
      activeRef.current && accountIdRef.current === accountId &&
      conversationIdRef.current === conversationId
    ) setItems(next);
    return next;
  }, [accountId, conversationId]);

  const flush = useCallback(async () => {
    if (disabled || !conversationId || !accountId || !navigator.onLine || isPageHidden()) return;
    if (flushingRef.current) {
      rerunFlushRef.current = true;
      return;
    }
    flushingRef.current = true;
    try {
      const pending = await loadItems();
      for (const item of pending) {
        if (
          !activeRef.current || accountIdRef.current !== accountId ||
          conversationIdRef.current !== conversationId || !navigator.onLine || isPageHidden()
        ) return;
        if (item.state === 'failed') continue;
        if (item.nextAttemptAt > Date.now()) {
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => { void flushRef.current(); }, item.nextAttemptAt - Date.now());
          return;
        }

        setSendingIds((current) => new Set(current).add(item.clientMessageId));
        try {
          const payload = await invoke<unknown>('desktop_post_direct_message', {
            conversationId,
            content: item.content,
            clientMessageId: item.clientMessageId,
            expectedAccountId: item.accountId,
            replyToMessageId: item.replyToMessageId,
            attachmentIds: item.attachments.map((attachment) => attachment.id),
          });
          const created = readCreatedMessage(payload, conversationId);
          const expectedReplyId = item.replyToMessageId?.toLowerCase() ?? null;
          const actualReplyId = created?.replyTo?.id.toLowerCase() ?? null;
          if (!created || created.content !== item.content || created.sender.userId.toLowerCase() !== item.accountId ||
            actualReplyId !== expectedReplyId ||
            created.attachments.map((attachment) => attachment.id).join(',') !== item.attachments.map((attachment) => attachment.id).join(',')) {
            throw new Error('The messages service returned an unexpected response.');
          }
          await removeDesktopDirectMessageOutboxItem(item.clientMessageId);
          if (
            activeRef.current && accountIdRef.current === item.accountId &&
            conversationIdRef.current === conversationId
          ) {
            setItems((current) => current.filter((candidate) => candidate.clientMessageId !== item.clientMessageId));
            setStorageMessage('');
            onMessageCreatedRef.current(created);
          }
        } catch (error) {
          const retryable = isRetryable(error);
          const attemptCount = retryable ? item.attemptCount + 1 : item.attemptCount;
          const state = !retryable || attemptCount >= MAX_AUTOMATIC_ATTEMPTS ? 'failed' : 'queued';
          const updated: DesktopDirectMessageOutboxItem = {
            ...item,
            attemptCount,
            nextAttemptAt: state === 'queued' ? Date.now() + retryDelay(attemptCount) : 0,
            state,
            lastError: readableDirectMessageError(error),
          };
          await updateDesktopDirectMessageOutboxItem(updated);
          if (
            activeRef.current && accountIdRef.current === item.accountId &&
            conversationIdRef.current === conversationId
          ) {
            setItems((current) => current.map((candidate) => candidate.clientMessageId === item.clientMessageId ? updated : candidate));
          }
          if (state === 'queued') {
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => { void flushRef.current(); }, updated.nextAttemptAt - Date.now());
            return;
          }
        } finally {
          setSendingIds((current) => {
            const next = new Set(current);
            next.delete(item.clientMessageId);
            return next;
          });
        }
      }
    } catch {
      if (activeRef.current && conversationIdRef.current === conversationId) {
        setStorageMessage('Offline messages could not be read or updated in desktop storage.');
      }
    } finally {
      flushingRef.current = false;
      if (rerunFlushRef.current && activeRef.current) {
        rerunFlushRef.current = false;
        queueMicrotask(() => { void flushRef.current(); });
      }
    }
  }, [accountId, conversationId, disabled, loadItems]);
  flushRef.current = flush;

  useEffect(() => {
    activeRef.current = true;
    setItems([]);
    setStorageMessage('');
    if (conversationId) {
      void loadItems().catch(() => {
        if (activeRef.current && accountIdRef.current === accountId && conversationIdRef.current === conversationId) {
          setStorageMessage('Offline messages could not be read from desktop storage.');
        }
      });
      void flush();
    }
    const start = () => { void flushRef.current(); };
    const onVisibility = () => { if (document.visibilityState === 'visible') start(); };
    window.addEventListener('online', start);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      activeRef.current = false;
      window.removeEventListener('online', start);
      document.removeEventListener('visibilitychange', onVisibility);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [accountId, conversationId, flush, loadItems]);

  const enqueue = useCallback(async (
    content: string,
    replyToMessageId: string | null = null,
    attachments: readonly MessageAttachment[] = [],
  ) => {
    if (disabled) throw new Error('This conversation is read-only.');
    if (!conversationId) throw new Error('Choose a conversation before sending a message.');
    const safeAttachments = readMessageAttachments(attachments);
    if (!safeAttachments || !readDirectMessageCreateRequest({
      content,
      attachmentIds: safeAttachments.map((attachment) => attachment.id),
    })) throw new Error('Write a valid message or attach at least one file.');
    const item = await enqueueDesktopDirectMessage({
      accountId,
      conversationId,
      clientMessageId: crypto.randomUUID(),
      content,
      attachments: safeAttachments,
      replyToMessageId,
      createdAt: new Date().toISOString(),
    });
    if (activeRef.current && conversationIdRef.current === conversationId && accountIdRef.current === accountId) {
      setItems((current) => [...current, item].sort((left, right) => left.createdAt.localeCompare(right.createdAt)));
      setStorageMessage('');
      void flushRef.current();
    }
  }, [accountId, conversationId, disabled]);

  const retry = useCallback(async (clientMessageId: string) => {
    if (disabled) return;
    const item = items.find((candidate) => candidate.clientMessageId === clientMessageId);
    if (!item || item.state !== 'failed' || accountIdRef.current !== item.accountId) return;
    const updated: DesktopDirectMessageOutboxItem = {
      ...item,
      attemptCount: 0,
      nextAttemptAt: 0,
      state: 'queued',
      lastError: null,
    };
    try {
      await updateDesktopDirectMessageOutboxItem(updated);
      setItems((current) => current.map((candidate) => candidate.clientMessageId === clientMessageId ? updated : candidate));
      void flushRef.current();
    } catch {
      setStorageMessage('This queued message could not be updated in desktop storage.');
    }
  }, [disabled, items]);

  const remove = useCallback(async (clientMessageId: string) => {
    const item = items.find((candidate) => candidate.clientMessageId === clientMessageId);
    if (!item || sendingIds.has(clientMessageId) || accountIdRef.current !== item.accountId) return;
    try {
      await removeDesktopDirectMessageOutboxItem(clientMessageId);
      void Promise.allSettled(item.attachments.map((attachment) =>
        discardDesktopMessageAttachment(attachment.id, item.accountId),
      ));
      setItems((current) => current.filter((candidate) => candidate.clientMessageId !== clientMessageId));
    } catch {
      setStorageMessage('This queued message could not be removed from desktop storage.');
    }
  }, [items, sendingIds]);

  return { items, sendingIds, storageMessage, enqueue, retry, remove };
}
