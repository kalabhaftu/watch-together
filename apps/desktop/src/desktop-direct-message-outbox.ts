import {
  isDirectMessageUserId,
  readDirectMessageCreateRequest,
} from '../../../packages/contracts/direct-messages';
import { readMessageAttachments, type MessageAttachment } from '../../../packages/contracts/message-attachments';
import { isDesktopAccountDeleted } from './desktop-deleted-account-guard';

export type DesktopDirectMessageOutboxState = 'queued' | 'failed';

export type DesktopDirectMessageOutboxItem = {
  accountId: string;
  conversationId: string;
  clientMessageId: string;
  content: string;
  attachments: MessageAttachment[];
  replyToMessageId: string | null;
  createdAt: string;
  attemptCount: number;
  nextAttemptAt: number;
  state: DesktopDirectMessageOutboxState;
  lastError: string | null;
};

type StoredItem = DesktopDirectMessageOutboxItem & { scopeKey: string };

const DATABASE_NAME = 'watch-desktop-direct-message-outbox';
const DATABASE_VERSION = 1;
const STORE_NAME = 'messages';
export const MAX_DESKTOP_DIRECT_OUTBOX_ITEMS = 20;
export const MAX_ACCOUNT_DESKTOP_DIRECT_OUTBOX_ITEMS = 100;

let databasePromise: Promise<IDBDatabase> | null = null;

function scopeKey(accountId: string, conversationId: string): string {
  return `${accountId}:${conversationId}`;
}

function readStoredItem(value: unknown): StoredItem | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const item = value as Partial<StoredItem>;
  const replyToMessageId = item.replyToMessageId ?? null;
  const attachments = item.attachments === undefined ? [] : readMessageAttachments(item.attachments);
  if (
    !attachments ||
    !isDirectMessageUserId(item.accountId ?? '') ||
    !isDirectMessageUserId(item.conversationId ?? '') ||
    !isDirectMessageUserId(item.clientMessageId ?? '') ||
    !readDirectMessageCreateRequest({
      content: item.content,
      attachmentIds: attachments.map((attachment) => attachment.id),
    }) ||
    (replyToMessageId !== null && !isDirectMessageUserId(replyToMessageId)) ||
    typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt)) ||
    !Number.isSafeInteger(item.attemptCount) || (item.attemptCount as number) < 0 ||
    !Number.isSafeInteger(item.nextAttemptAt) ||
    (item.state !== 'queued' && item.state !== 'failed') ||
    (item.lastError !== null && typeof item.lastError !== 'string') ||
    item.scopeKey !== scopeKey(item.accountId ?? '', item.conversationId ?? '')
  ) return null;
  return {
    accountId: item.accountId!,
    conversationId: item.conversationId!,
    clientMessageId: item.clientMessageId!,
    content: item.content!,
    attachments,
    replyToMessageId,
    createdAt: item.createdAt!,
    attemptCount: item.attemptCount!,
    nextAttemptAt: item.nextAttemptAt!,
    state: item.state!,
    lastError: item.lastError!,
    scopeKey: item.scopeKey!,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Desktop message storage is unavailable.'));
  if (databasePromise) return databasePromise;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE_NAME, { keyPath: 'clientMessageId' });
      store.createIndex('scopeKey', 'scopeKey', { unique: false });
      store.createIndex('accountId', 'accountId', { unique: false });
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        databasePromise = null;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error('Desktop messages could not be opened.'));
    request.onblocked = () => reject(new Error('Desktop message storage is busy.'));
  }).catch((error: unknown) => {
    databasePromise = null;
    throw error;
  });
  databasePromise = opening;
  return opening;
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Desktop message storage failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Desktop message storage was interrupted.'));
  });
}

function publicItem(item: StoredItem): DesktopDirectMessageOutboxItem {
  const { scopeKey: _scopeKey, ...value } = item;
  return value;
}

export class DesktopDirectMessageOutboxFullError extends Error {
  constructor() {
    super(`The offline queue is limited to ${MAX_DESKTOP_DIRECT_OUTBOX_ITEMS} messages per conversation and ${MAX_ACCOUNT_DESKTOP_DIRECT_OUTBOX_ITEMS} per account.`);
    this.name = 'DesktopDirectMessageOutboxFullError';
  }
}

export async function listDesktopDirectMessageOutbox(
  accountId: string,
  conversationId: string,
): Promise<DesktopDirectMessageOutboxItem[]> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readonly');
  const request = transaction.objectStore(STORE_NAME).index('scopeKey').getAll(
    IDBKeyRange.only(scopeKey(accountId.toLowerCase(), conversationId.toLowerCase())),
  );
  const done = transactionDone(transaction);
  const values = await new Promise<unknown[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as unknown[]);
    request.onerror = () => reject(request.error ?? new Error('Desktop messages could not be read.'));
  });
  await done;
  return values.map(readStoredItem).filter((item): item is StoredItem => item !== null)
    .map(publicItem).sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

export async function enqueueDesktopDirectMessage(
  item: Pick<DesktopDirectMessageOutboxItem, 'accountId' | 'conversationId' | 'clientMessageId' | 'content' | 'replyToMessageId' | 'createdAt'> &
    Partial<Pick<DesktopDirectMessageOutboxItem, 'attachments'>>,
): Promise<DesktopDirectMessageOutboxItem> {
  if (!isDirectMessageUserId(item.accountId) || !isDirectMessageUserId(item.conversationId) ||
    !isDirectMessageUserId(item.clientMessageId)) {
    throw new Error('Direct message account identifier is invalid.');
  }
  if (isDesktopAccountDeleted(item.accountId)) {
    throw new Error('Messages cannot be queued for a deleted account.');
  }
  if (item.replyToMessageId !== null && !isDirectMessageUserId(item.replyToMessageId)) {
    throw new Error('Direct message reply identifier is invalid.');
  }
  const attachments = readMessageAttachments(item.attachments ?? []);
  if (!attachments || !readDirectMessageCreateRequest({
    content: item.content,
    attachmentIds: attachments.map((attachment) => attachment.id),
  })) {
    throw new Error('Write a valid message or attach at least one file.');
  }
  const database = await openDatabase();
  if (isDesktopAccountDeleted(item.accountId)) {
    throw new Error('Messages cannot be queued for a deleted account.');
  }
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  const accountId = item.accountId.toLowerCase();
  const conversationId = item.conversationId.toLowerCase();
  const record: StoredItem = {
    accountId,
    conversationId,
    clientMessageId: item.clientMessageId.toLowerCase(),
    content: item.content,
    attachments,
    replyToMessageId: item.replyToMessageId?.toLowerCase() ?? null,
    createdAt: item.createdAt,
    scopeKey: scopeKey(accountId, conversationId),
    attemptCount: 0,
    nextAttemptAt: 0,
    state: 'queued',
    lastError: null,
  };
  const done = transactionDone(transaction);
  try {
    await new Promise<void>((resolve, reject) => {
      let conversationCount: number | undefined;
      let accountCount: number | undefined;
      let handled = false;
      const finish = () => {
        if (handled || conversationCount === undefined || accountCount === undefined) return;
        handled = true;
        if (isDesktopAccountDeleted(record.accountId)) {
          reject(new Error('Messages cannot be queued for a deleted account.'));
          transaction.abort();
          return;
        }
        if (
          conversationCount >= MAX_DESKTOP_DIRECT_OUTBOX_ITEMS ||
          accountCount >= MAX_ACCOUNT_DESKTOP_DIRECT_OUTBOX_ITEMS
        ) {
          reject(new DesktopDirectMessageOutboxFullError());
          transaction.abort();
          return;
        }
        const addRequest = store.add(record);
        addRequest.onsuccess = () => resolve();
        addRequest.onerror = () => reject(addRequest.error ?? new Error('The message could not be queued.'));
      };
      const conversationRequest = store.index('scopeKey').count(IDBKeyRange.only(record.scopeKey));
      const accountRequest = store.index('accountId').count(IDBKeyRange.only(record.accountId));
      conversationRequest.onsuccess = () => { conversationCount = conversationRequest.result; finish(); };
      conversationRequest.onerror = () => reject(conversationRequest.error ?? new Error('Queue capacity could not be checked.'));
      accountRequest.onsuccess = () => { accountCount = accountRequest.result; finish(); };
      accountRequest.onerror = () => reject(accountRequest.error ?? new Error('Queue capacity could not be checked.'));
    });
    await done;
    return publicItem(record);
  } catch (error) {
    await done.catch(() => undefined);
    throw error;
  }
}

export async function updateDesktopDirectMessageOutboxItem(item: DesktopDirectMessageOutboxItem): Promise<void> {
  const attachments = readMessageAttachments(item.attachments);
  if (!isDirectMessageUserId(item.accountId) || !isDirectMessageUserId(item.conversationId) ||
    !isDirectMessageUserId(item.clientMessageId) || !attachments || !readDirectMessageCreateRequest({
    content: item.content,
    attachmentIds: attachments.map((attachment) => attachment.id),
  })) {
    throw new Error('The direct message queue item is invalid.');
  }
  if (isDesktopAccountDeleted(item.accountId)) {
    throw new Error('Messages cannot be saved for a deleted account.');
  }
  const database = await openDatabase();
  if (isDesktopAccountDeleted(item.accountId)) {
    throw new Error('Messages cannot be saved for a deleted account.');
  }
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const record: StoredItem = {
    accountId: item.accountId,
    conversationId: item.conversationId,
    clientMessageId: item.clientMessageId,
    content: item.content,
    attachments,
    replyToMessageId: item.replyToMessageId,
    createdAt: item.createdAt,
    attemptCount: item.attemptCount,
    nextAttemptAt: item.nextAttemptAt,
    state: item.state,
    lastError: item.lastError,
    scopeKey: scopeKey(item.accountId, item.conversationId),
  };
  transaction.objectStore(STORE_NAME).put(record);
  await transactionDone(transaction);
}

export async function clearDesktopDirectMessageOutboxForAccount(accountId: string): Promise<void> {
  if (!isDirectMessageUserId(accountId)) throw new Error('Direct message account identifier is invalid.');

  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const done = transactionDone(transaction);
  try {
    await new Promise<void>((resolve, reject) => {
      const request = transaction.objectStore(STORE_NAME).index('accountId').openCursor(
        IDBKeyRange.only(accountId.toLowerCase()),
      );
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        cursor.delete();
        cursor.continue();
      };
      request.onerror = () => reject(request.error ?? new Error('Direct message drafts could not be cleared.'));
    });
    await done;
  } catch (error) {
    await done.catch(() => undefined);
    throw error;
  }
}

export async function removeDesktopDirectMessageOutboxItem(clientMessageId: string): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  transaction.objectStore(STORE_NAME).delete(clientMessageId.toLowerCase());
  await transactionDone(transaction);
}
