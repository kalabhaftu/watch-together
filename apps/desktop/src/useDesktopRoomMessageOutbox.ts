import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isRoomMessageClientId,
  readRoomMessageCreateRequest,
  type RoomMessage,
} from '../../../packages/contracts/room-messages';
import { readMessageAttachments, type MessageAttachment } from '../../../packages/contracts/message-attachments';
import { readableRoomMessageError } from './desktop-room-message-utils';
import { discardDesktopMessageAttachment } from './desktop-message-attachment-client';
import { postDesktopRoomMessage } from './desktop-room-message-send-client';
import {
  enqueueDesktopRoomMessageOutbox,
  listDesktopRoomMessageOutbox,
  removeDesktopRoomMessageOutboxItem,
  updateDesktopRoomMessageOutboxItem,
  type DesktopRoomMessageOutboxItem,
} from './desktop-room-message-outbox';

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
      value.status === 0 || value.status === 408 || value.status === 425 ||
      value.status === 429 || value.status >= 500
    ));
}

function scopeKey(accountId: string, roomId: string): string {
  return `${accountId.toLowerCase()}:${roomId.toLowerCase()}`;
}

function canFlush(): boolean {
  return navigator.onLine && document.visibilityState === 'visible';
}

export function useDesktopRoomMessageOutbox({
  accountId,
  roomId,
  disabled,
  onMessageCreated,
}: {
  accountId: string;
  roomId: string;
  disabled: boolean;
  onMessageCreated(message: RoomMessage): void;
}) {
  const [items, setItems] = useState<DesktopRoomMessageOutboxItem[]>([]);
  const [sendingIds, setSendingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [storageMessage, setStorageMessage] = useState('');
  const [stateScopeKey, setStateScopeKey] = useState(() => scopeKey(accountId, roomId));
  const accountIdRef = useRef(accountId);
  const roomIdRef = useRef(roomId);
  const disabledRef = useRef(disabled);
  const activeRef = useRef(true);
  const flushingRef = useRef(false);
  const rerunFlushRef = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onMessageCreatedRef = useRef(onMessageCreated);
  accountIdRef.current = accountId;
  roomIdRef.current = roomId;
  disabledRef.current = disabled;
  onMessageCreatedRef.current = onMessageCreated;

  const currentScopeKey = scopeKey(accountId, roomId);
  const scopeMatches = stateScopeKey === currentScopeKey;

  const loadItems = useCallback(async (): Promise<DesktopRoomMessageOutboxItem[]> => {
    const listed = await listDesktopRoomMessageOutbox(accountId, roomId);
    const next = listed.filter((item) =>
      item.accountId.toLowerCase() === accountId.toLowerCase() &&
      item.roomId.toLowerCase() === roomId.toLowerCase(),
    );
    if (
      activeRef.current && accountIdRef.current.toLowerCase() === accountId.toLowerCase() &&
      roomIdRef.current.toLowerCase() === roomId.toLowerCase()
    ) setItems(next);
    return next;
  }, [accountId, roomId]);

  const flush = useCallback(async () => {
    if (disabled || !accountId || !roomId || !canFlush()) return;
    if (flushingRef.current) {
      rerunFlushRef.current = true;
      return;
    }
    flushingRef.current = true;
    try {
      const pending = await loadItems();
      for (const item of pending) {
        if (
          !activeRef.current || accountIdRef.current.toLowerCase() !== accountId.toLowerCase() ||
          roomIdRef.current.toLowerCase() !== roomId.toLowerCase() ||
          item.accountId.toLowerCase() !== accountId.toLowerCase() ||
          item.roomId.toLowerCase() !== roomId.toLowerCase() || disabledRef.current || !canFlush()
        ) return;
        if (item.state === 'failed') continue;
        if (item.nextAttemptAt > Date.now()) {
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => { void flushRef.current(); }, item.nextAttemptAt - Date.now());
          return;
        }

        setSendingIds((current) => new Set(current).add(item.clientMessageId));
        try {
          const created = await postDesktopRoomMessage({
            roomId,
            content: item.content,
            clientMessageId: item.clientMessageId,
            expectedAccountId: item.accountId,
            replyToMessageId: item.replyToMessageId,
            attachments: item.attachments,
          });
          await removeDesktopRoomMessageOutboxItem(item.clientMessageId);
          if (
            activeRef.current && accountIdRef.current.toLowerCase() === item.accountId.toLowerCase() &&
            roomIdRef.current.toLowerCase() === item.roomId.toLowerCase()
          ) {
            setItems((current) => current.filter((candidate) => candidate.clientMessageId !== item.clientMessageId));
            setStorageMessage('');
            onMessageCreatedRef.current(created);
          }
        } catch (cause) {
          const retryable = isRetryable(cause);
          const attemptCount = retryable ? item.attemptCount + 1 : item.attemptCount;
          const state = !retryable || attemptCount >= MAX_AUTOMATIC_ATTEMPTS ? 'failed' : 'queued';
          const updated: DesktopRoomMessageOutboxItem = {
            ...item,
            attemptCount,
            nextAttemptAt: state === 'queued' ? Date.now() + retryDelay(attemptCount) : 0,
            state,
            lastError: readableRoomMessageError(cause),
          };
          await updateDesktopRoomMessageOutboxItem(updated);
          if (
            activeRef.current && accountIdRef.current.toLowerCase() === item.accountId.toLowerCase() &&
            roomIdRef.current.toLowerCase() === item.roomId.toLowerCase()
          ) {
            setItems((current) => current.map((candidate) => candidate.clientMessageId === item.clientMessageId ? updated : candidate));
          }
          if (state === 'queued') {
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => { void flushRef.current(); }, updated.nextAttemptAt - Date.now());
            return;
          }
        } finally {
          if (
            activeRef.current && accountIdRef.current.toLowerCase() === accountId.toLowerCase() &&
            roomIdRef.current.toLowerCase() === roomId.toLowerCase()
          ) {
            setSendingIds((current) => {
              const next = new Set(current);
              next.delete(item.clientMessageId);
              return next;
            });
          }
        }
      }
    } catch {
      if (
        activeRef.current && accountIdRef.current.toLowerCase() === accountId.toLowerCase() &&
        roomIdRef.current.toLowerCase() === roomId.toLowerCase()
      ) setStorageMessage('Pending room messages could not be read or updated in desktop storage.');
    } finally {
      flushingRef.current = false;
      if (rerunFlushRef.current && activeRef.current) {
        rerunFlushRef.current = false;
        queueMicrotask(() => { void flushRef.current(); });
      }
    }
  }, [accountId, disabled, loadItems, roomId]);
  flushRef.current = flush;

  useEffect(() => {
    activeRef.current = true;
    setItems([]);
    setSendingIds(new Set());
    setStorageMessage('');
    setStateScopeKey(currentScopeKey);
    void loadItems().catch(() => {
      if (
        activeRef.current && accountIdRef.current.toLowerCase() === accountId.toLowerCase() &&
        roomIdRef.current.toLowerCase() === roomId.toLowerCase()
      ) setStorageMessage('Pending room messages could not be read from desktop storage.');
    });
    void flush();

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
  }, [accountId, currentScopeKey, disabled, flush, loadItems, roomId]);

  const enqueue = useCallback(async (
    content: string,
    expectedRoomId: string,
    expectedAccountId: string,
    replyToMessageId?: string,
    attachments: readonly MessageAttachment[] = [],
  ) => {
    if (
      roomIdRef.current.toLowerCase() !== expectedRoomId.toLowerCase() ||
      accountIdRef.current.toLowerCase() !== expectedAccountId.toLowerCase()
    ) throw new Error('The room or signed-in account changed. Review the message before sending.');
    if (disabledRef.current) throw new Error('Room chat is unavailable. Reopen the room before sending.');
    if (!isRoomMessageClientId(expectedAccountId) || !isRoomMessageClientId(expectedRoomId)) {
      throw new Error('The room or account identifier is invalid.');
    }
    const clientMessageId = crypto.randomUUID();
    const safeAttachments = readMessageAttachments(attachments);
    if (!safeAttachments) throw new Error('The attachment list is invalid.');
    const request = readRoomMessageCreateRequest({
      content,
      clientMessageId,
      expectedAccountId,
      attachmentIds: safeAttachments.map((attachment) => attachment.id),
      ...(replyToMessageId ? { replyToMessageId } : {}),
    });
    if (!request) throw new Error('Write a valid 1–2,000 character message before sending.');

    const item = await enqueueDesktopRoomMessageOutbox({
      accountId: expectedAccountId,
      roomId: expectedRoomId,
      clientMessageId: request.clientMessageId!,
      content: request.content,
      attachments: safeAttachments,
      replyToMessageId: request.replyToMessageId ?? null,
      createdAt: new Date().toISOString(),
    });
    if (
      activeRef.current && accountIdRef.current.toLowerCase() === item.accountId.toLowerCase() &&
      roomIdRef.current.toLowerCase() === item.roomId.toLowerCase()
    ) {
      setItems((current) => [...current, item].sort((left, right) => left.createdAt.localeCompare(right.createdAt)));
      setStorageMessage('');
      void flushRef.current();
    }
  }, []);

  const retry = useCallback(async (clientMessageId: string) => {
    if (disabledRef.current) return;
    const item = items.find((candidate) => candidate.clientMessageId === clientMessageId);
    if (
      !item || item.state !== 'failed' || sendingIds.has(clientMessageId) ||
      accountIdRef.current.toLowerCase() !== item.accountId.toLowerCase() ||
      roomIdRef.current.toLowerCase() !== item.roomId.toLowerCase()
    ) return;
    const updated: DesktopRoomMessageOutboxItem = {
      ...item,
      attemptCount: 0,
      nextAttemptAt: 0,
      state: 'queued',
      lastError: null,
    };
    try {
      await updateDesktopRoomMessageOutboxItem(updated);
      setItems((current) => current.map((candidate) => candidate.clientMessageId === clientMessageId ? updated : candidate));
      setStorageMessage('');
      void flushRef.current();
    } catch {
      setStorageMessage('This queued room message could not be updated in desktop storage.');
    }
  }, [items, sendingIds]);

  const remove = useCallback(async (clientMessageId: string) => {
    const item = items.find((candidate) => candidate.clientMessageId === clientMessageId);
    if (
      !item || sendingIds.has(clientMessageId) ||
      accountIdRef.current.toLowerCase() !== item.accountId.toLowerCase() ||
      roomIdRef.current.toLowerCase() !== item.roomId.toLowerCase()
    ) return;
    try {
      await removeDesktopRoomMessageOutboxItem(clientMessageId);
      void Promise.allSettled(item.attachments.map((attachment) =>
        discardDesktopMessageAttachment(attachment.id, item.accountId),
      ));
      setItems((current) => current.filter((candidate) => candidate.clientMessageId !== clientMessageId));
      setStorageMessage('');
    } catch {
      setStorageMessage('This queued room message could not be removed from desktop storage.');
    }
  }, [items, sendingIds]);

  return {
    items: scopeMatches ? items : [],
    sendingIds: scopeMatches ? sendingIds : new Set<string>(),
    storageMessage: scopeMatches ? storageMessage : '',
    enqueue,
    retry,
    remove,
  };
}
