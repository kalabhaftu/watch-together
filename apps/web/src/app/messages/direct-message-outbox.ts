import {
  isDirectMessageUserId,
  isValidDirectMessageContent,
} from '../../../../../packages/contracts/direct-messages';
import {
  readMessageAttachments,
  type MessageAttachment,
} from '../../../../../packages/contracts/message-attachments';

export type DirectMessageOutboxState = 'queued' | 'failed';

export type DirectMessageOutboxItem = {
  accountId: string;
  conversationId: string;
  clientMessageId: string;
  content: string;
  attachments: MessageAttachment[];
  replyToMessageId: string | null;
  createdAt: string;
  attemptCount: number;
  nextAttemptAt: number;
  state: DirectMessageOutboxState;
  lastError: string | null;
};

type StoredItem = DirectMessageOutboxItem & { scopeKey: string };

const DATABASE_NAME = 'watch-direct-message-outbox';
const DATABASE_VERSION = 1;
const STORE_NAME = 'messages';
export const MAX_DIRECT_OUTBOX_ITEMS = 20;
export const MAX_ACCOUNT_DIRECT_OUTBOX_ITEMS = 100;

let databasePromise: Promise<IDBDatabase> | null = null;

function validUuid(value: unknown): value is string {
  return typeof value === 'string' && isDirectMessageUserId(value);
}

function readStoredItem(value: unknown): StoredItem | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const item = value as Partial<StoredItem>;
  const replyToMessageId = item.replyToMessageId === undefined ? null : item.replyToMessageId;
  const attachments = item.attachments === undefined ? [] : readMessageAttachments(item.attachments);
  if (
    !validUuid(item.accountId) || !validUuid(item.conversationId) || !validUuid(item.clientMessageId) ||
    (!isValidDirectMessageContent(item.content) && !(item.content === '' && attachments !== null && attachments.length > 0)) ||
    attachments === null ||
    (replyToMessageId !== null && (typeof replyToMessageId !== 'string' || !validUuid(replyToMessageId))) ||
    typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt)) ||
    !Number.isSafeInteger(item.attemptCount) || (item.attemptCount as number) < 0 ||
    !Number.isSafeInteger(item.nextAttemptAt) ||
    (item.state !== 'queued' && item.state !== 'failed') ||
    (item.lastError !== null && typeof item.lastError !== 'string') ||
    item.scopeKey !== scopeKey(item.accountId, item.conversationId)
  ) return null;
  return { ...item, attachments, replyToMessageId } as StoredItem;
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Offline message storage is unavailable in this browser.'));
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
    request.onerror = () => reject(request.error ?? new Error('Offline messages could not be opened.'));
    request.onblocked = () => reject(new Error('Offline message storage is busy in another tab.'));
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
    transaction.onerror = () => reject(transaction.error ?? new Error('Offline message storage failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Offline message storage was interrupted.'));
  });
}

function scopeKey(accountId: string, conversationId: string): string {
  return `${accountId}:${conversationId}`;
}

function publicItem(item: StoredItem): DirectMessageOutboxItem {
  const { scopeKey: _scopeKey, ...value } = item;
  return value;
}

export class DirectMessageOutboxFullError extends Error {
  constructor() {
    super(`The offline queue is limited to ${MAX_DIRECT_OUTBOX_ITEMS} messages per conversation and ${MAX_ACCOUNT_DIRECT_OUTBOX_ITEMS} per account.`);
    this.name = 'DirectMessageOutboxFullError';
  }
}

export async function listDirectMessageOutbox(accountId: string, conversationId: string): Promise<DirectMessageOutboxItem[]> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readonly');
  const request = transaction.objectStore(STORE_NAME).index('scopeKey').getAll(IDBKeyRange.only(scopeKey(accountId, conversationId)));
  const done = transactionDone(transaction);
  const values = await new Promise<unknown[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as unknown[]);
    request.onerror = () => reject(request.error ?? new Error('Offline messages could not be read.'));
  });
  await done;
  return values.map(readStoredItem).filter((item): item is StoredItem => item !== null)
    .map(publicItem).sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

export async function enqueueDirectMessage(
  item: Pick<DirectMessageOutboxItem, 'accountId' | 'conversationId' | 'clientMessageId' | 'content' | 'replyToMessageId' | 'createdAt'> & {
    attachments?: readonly MessageAttachment[];
  },
): Promise<DirectMessageOutboxItem> {
  const attachments = readMessageAttachments(item.attachments ?? []);
  if (!attachments || (!isValidDirectMessageContent(item.content) && !(item.content === '' && attachments.length > 0))) {
    throw new Error('The queued message is invalid.');
  }
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  const accountId = item.accountId.toLowerCase();
  const conversationId = item.conversationId.toLowerCase();
  const record: StoredItem = {
    ...item,
    accountId,
    conversationId,
    clientMessageId: item.clientMessageId.toLowerCase(),
    attachments,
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
        if (conversationCount >= MAX_DIRECT_OUTBOX_ITEMS || accountCount >= MAX_ACCOUNT_DIRECT_OUTBOX_ITEMS) {
          reject(new DirectMessageOutboxFullError());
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

export async function updateDirectMessageOutboxItem(item: DirectMessageOutboxItem): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const record: StoredItem = { ...item, scopeKey: scopeKey(item.accountId, item.conversationId) };
  transaction.objectStore(STORE_NAME).put(record);
  await transactionDone(transaction);
}

export async function removeDirectMessageOutboxItem(clientMessageId: string): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  transaction.objectStore(STORE_NAME).delete(clientMessageId);
  await transactionDone(transaction);
}

export async function clearDirectMessageOutboxForAccount(accountId: string): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const request = transaction.objectStore(STORE_NAME).index('accountId')
    .openCursor(IDBKeyRange.only(accountId.toLowerCase()));
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    cursor.delete();
    cursor.continue();
  };
  await transactionDone(transaction);
}
