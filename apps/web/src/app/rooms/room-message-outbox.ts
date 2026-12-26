import { MAX_ROOM_MESSAGE_LENGTH } from '../../../../../packages/contracts/room-messages';
import { readMessageAttachments, type MessageAttachment } from '../../../../../packages/contracts/message-attachments';

export type RoomMessageOutboxState = 'queued' | 'failed';

export type RoomMessageOutboxItem = {
  accountId: string;
  roomId: string;
  clientMessageId: string;
  content: string;
  replyToMessageId: string | null;
  attachments: MessageAttachment[];
  includePlaybackTime?: true;
  createdAt: string;
  attemptCount: number;
  nextAttemptAt: number;
  state: RoomMessageOutboxState;
  lastError: string | null;
};

type StoredRoomMessageOutboxItem = RoomMessageOutboxItem & { scopeKey: string };

const DATABASE_NAME = 'watch-room-message-outbox';
const DATABASE_VERSION = 1;
const STORE_NAME = 'messages';
export const MAX_ROOM_OUTBOX_ITEMS = 20;
export const MAX_ACCOUNT_OUTBOX_ITEMS = 100;

let databasePromise: Promise<IDBDatabase> | null = null;

function validUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function readStoredItem(value: unknown): StoredRoomMessageOutboxItem | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const item = value as Partial<StoredRoomMessageOutboxItem>;
  const replyToMessageId = item.replyToMessageId === undefined ? null : item.replyToMessageId;
  const attachments = item.attachments === undefined ? [] : readMessageAttachments(item.attachments);
  if (
    !validUuid(item.accountId) || !validUuid(item.roomId) || !validUuid(item.clientMessageId) ||
    typeof item.content !== 'string' || item.content.includes('\u0000') ||
    (!item.content.trim() && (!attachments || attachments.length === 0)) ||
    Array.from(item.content).length > MAX_ROOM_MESSAGE_LENGTH ||
    new TextEncoder().encode(item.content).byteLength > MAX_ROOM_MESSAGE_LENGTH * 4 ||
    (replyToMessageId !== null && !validUuid(replyToMessageId)) ||
    !attachments ||
    (item.includePlaybackTime !== undefined && item.includePlaybackTime !== true) ||
    typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt)) ||
    !Number.isSafeInteger(item.attemptCount) || (item.attemptCount as number) < 0 ||
    !Number.isSafeInteger(item.nextAttemptAt) ||
    (item.state !== 'queued' && item.state !== 'failed') ||
    (item.lastError !== null && typeof item.lastError !== 'string') ||
    item.scopeKey !== `${item.accountId}:${item.roomId}`
  ) return null;
  return { ...item, replyToMessageId, attachments } as StoredRoomMessageOutboxItem;
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Offline message storage is unavailable in this browser.'));
  if (databasePromise) return databasePromise;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      const store = database.createObjectStore(STORE_NAME, { keyPath: 'clientMessageId' });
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
    request.onerror = () => reject(request.error ?? new Error('Offline message storage could not be opened.'));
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

function scopeKey(accountId: string, roomId: string): string {
  return `${accountId}:${roomId}`;
}

function publicItem(item: StoredRoomMessageOutboxItem): RoomMessageOutboxItem {
  const { scopeKey: _scopeKey, ...value } = item;
  return value;
}

export class RoomMessageOutboxFullError extends Error {
  constructor() {
    super(`The offline queue is limited to ${MAX_ROOM_OUTBOX_ITEMS} messages per room and ${MAX_ACCOUNT_OUTBOX_ITEMS} per account.`);
    this.name = 'RoomMessageOutboxFullError';
  }
}

export async function listRoomOutboxItems(accountId: string, roomId: string): Promise<RoomMessageOutboxItem[]> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readonly');
  const request = transaction.objectStore(STORE_NAME).index('scopeKey').getAll(IDBKeyRange.only(scopeKey(accountId, roomId)));
  const done = transactionDone(transaction);
  const values = await new Promise<unknown[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as unknown[]);
    request.onerror = () => reject(request.error ?? new Error('Offline messages could not be read.'));
  });
  await done;
  return values.map(readStoredItem).filter((item): item is StoredRoomMessageOutboxItem => item !== null)
    .map(publicItem).sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

export async function enqueueRoomMessage(
  item: Omit<RoomMessageOutboxItem, 'attemptCount' | 'nextAttemptAt' | 'state' | 'lastError' | 'attachments'> & {
    attachments?: MessageAttachment[];
  },
): Promise<RoomMessageOutboxItem> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  const record: StoredRoomMessageOutboxItem = {
    ...item,
    attachments: item.attachments ?? [],
    accountId: item.accountId.toLowerCase(),
    roomId: item.roomId.toLowerCase(),
    clientMessageId: item.clientMessageId.toLowerCase(),
    scopeKey: scopeKey(item.accountId.toLowerCase(), item.roomId.toLowerCase()),
    attemptCount: 0,
    nextAttemptAt: 0,
    state: 'queued',
    lastError: null,
  };
  const done = transactionDone(transaction);
  try {
    await new Promise<void>((resolve, reject) => {
      let roomCount: number | undefined;
      let accountCount: number | undefined;
      let handled = false;
      const finish = () => {
        if (handled || roomCount === undefined || accountCount === undefined) return;
        handled = true;
        if (roomCount >= MAX_ROOM_OUTBOX_ITEMS || accountCount >= MAX_ACCOUNT_OUTBOX_ITEMS) {
          reject(new RoomMessageOutboxFullError());
          transaction.abort();
          return;
        }
        const addRequest = store.add(record);
        addRequest.onsuccess = () => resolve();
        addRequest.onerror = () => reject(addRequest.error ?? new Error('The message could not be added to the offline queue.'));
      };
      const roomCountRequest = store.index('scopeKey').count(IDBKeyRange.only(record.scopeKey));
      const accountCountRequest = store.index('accountId').count(IDBKeyRange.only(record.accountId));
      roomCountRequest.onsuccess = () => { roomCount = roomCountRequest.result; finish(); };
      roomCountRequest.onerror = () => reject(roomCountRequest.error ?? new Error('Offline queue capacity could not be checked.'));
      accountCountRequest.onsuccess = () => { accountCount = accountCountRequest.result; finish(); };
      accountCountRequest.onerror = () => reject(accountCountRequest.error ?? new Error('Offline queue capacity could not be checked.'));
    });
    await done;
    return publicItem(record);
  } catch (error) {
    await done.catch(() => undefined);
    throw error;
  }
}

export async function updateRoomOutboxItem(item: RoomMessageOutboxItem): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const record: StoredRoomMessageOutboxItem = { ...item, scopeKey: scopeKey(item.accountId, item.roomId) };
  transaction.objectStore(STORE_NAME).put(record);
  await transactionDone(transaction);
}

export async function removeRoomOutboxItem(clientMessageId: string): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  transaction.objectStore(STORE_NAME).delete(clientMessageId);
  await transactionDone(transaction);
}

export async function clearRoomOutboxForAccount(accountId: string): Promise<void> {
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
