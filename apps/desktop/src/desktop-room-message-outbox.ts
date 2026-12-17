import {
  readMessageAttachments,
  type MessageAttachment,
} from '../../../packages/contracts/message-attachments';
import {
  isRoomMessageClientId,
  readRoomMessageCreateRequest,
} from '../../../packages/contracts/room-messages';
import { isDesktopAccountDeleted } from './desktop-deleted-account-guard';

export type DesktopRoomMessageOutboxState = 'queued' | 'failed';

export type DesktopRoomMessageOutboxItem = {
  accountId: string;
  roomId: string;
  clientMessageId: string;
  content: string;
  attachments: MessageAttachment[];
  replyToMessageId: string | null;
  createdAt: string;
  attemptCount: number;
  nextAttemptAt: number;
  state: DesktopRoomMessageOutboxState;
  lastError: string | null;
};

type StoredItem = DesktopRoomMessageOutboxItem & { scopeKey: string };

const DATABASE_NAME = 'watch-desktop-room-message-outbox';
const DATABASE_VERSION = 1;
const STORE_NAME = 'messages';
export const MAX_DESKTOP_ROOM_OUTBOX_ITEMS = 20;
export const MAX_ACCOUNT_DESKTOP_ROOM_OUTBOX_ITEMS = 100;

let databasePromise: Promise<IDBDatabase> | null = null;

function scopeKey(accountId: string, roomId: string): string {
  return `${accountId}:${roomId}`;
}

function hasValidContentAndIds(item: Partial<DesktopRoomMessageOutboxItem>): boolean {
  const replyToMessageId = item.replyToMessageId;
  const attachments = readMessageAttachments(item.attachments ?? []);
  if (!attachments) return false;
  return isRoomMessageClientId(item.accountId) &&
    isRoomMessageClientId(item.roomId) &&
    isRoomMessageClientId(item.clientMessageId) &&
    (replyToMessageId === undefined || replyToMessageId === null || isRoomMessageClientId(replyToMessageId)) &&
    readRoomMessageCreateRequest({
      content: item.content,
      clientMessageId: item.clientMessageId,
      expectedAccountId: item.accountId,
      attachmentIds: attachments.map((attachment) => attachment.id),
      ...(typeof replyToMessageId === 'string' ? { replyToMessageId } : {}),
    }) !== null;
}

function readStoredItem(value: unknown): StoredItem | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const item = value as Partial<StoredItem>;
  const attachments = item.attachments === undefined ? [] : readMessageAttachments(item.attachments);
  if (
    !hasValidContentAndIds(item) ||
    !attachments ||
    item.accountId !== item.accountId?.toLowerCase() ||
    item.roomId !== item.roomId?.toLowerCase() ||
    item.clientMessageId !== item.clientMessageId?.toLowerCase() ||
    typeof item.createdAt !== 'string' || item.createdAt.length > 40 || !Number.isFinite(Date.parse(item.createdAt)) ||
    !Number.isSafeInteger(item.attemptCount) || (item.attemptCount as number) < 0 ||
    !Number.isSafeInteger(item.nextAttemptAt) || (item.nextAttemptAt as number) < 0 ||
    (item.state !== 'queued' && item.state !== 'failed') ||
    (item.lastError !== null && (typeof item.lastError !== 'string' || item.lastError.length > 2_000)) ||
    item.scopeKey !== scopeKey(item.accountId ?? '', item.roomId ?? '')
  ) return null;
  return {
    accountId: item.accountId!,
    roomId: item.roomId!,
    clientMessageId: item.clientMessageId!,
    content: item.content!,
    attachments,
    replyToMessageId: item.replyToMessageId ?? null,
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

function publicItem(item: StoredItem): DesktopRoomMessageOutboxItem {
  const { scopeKey: _scopeKey, ...value } = item;
  return value;
}

export class DesktopRoomMessageOutboxFullError extends Error {
  constructor() {
    super(`The offline queue is limited to ${MAX_DESKTOP_ROOM_OUTBOX_ITEMS} messages per room and ${MAX_ACCOUNT_DESKTOP_ROOM_OUTBOX_ITEMS} per account.`);
    this.name = 'DesktopRoomMessageOutboxFullError';
  }
}

export async function listDesktopRoomMessageOutbox(
  accountId: string,
  roomId: string,
): Promise<DesktopRoomMessageOutboxItem[]> {
  if (!isRoomMessageClientId(accountId) || !isRoomMessageClientId(roomId)) {
    throw new Error('Room message storage scope is invalid.');
  }
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readonly');
  const request = transaction.objectStore(STORE_NAME).index('scopeKey').getAll(
    IDBKeyRange.only(scopeKey(accountId.toLowerCase(), roomId.toLowerCase())),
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

export async function enqueueDesktopRoomMessageOutbox(
  item: Pick<DesktopRoomMessageOutboxItem, 'accountId' | 'roomId' | 'clientMessageId' | 'content' | 'replyToMessageId' | 'createdAt'> &
    Partial<Pick<DesktopRoomMessageOutboxItem, 'attachments'>>,
): Promise<DesktopRoomMessageOutboxItem> {
  if (!hasValidContentAndIds(item) || typeof item.createdAt !== 'string' ||
    item.createdAt.length > 40 || !Number.isFinite(Date.parse(item.createdAt))) {
    throw new Error('Room message could not be added to the offline queue.');
  }
  if (isDesktopAccountDeleted(item.accountId)) {
    throw new Error('Messages cannot be queued for a deleted account.');
  }
  const database = await openDatabase();
  if (isDesktopAccountDeleted(item.accountId)) {
    throw new Error('Messages cannot be queued for a deleted account.');
  }
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  const accountId = item.accountId.toLowerCase();
  const roomId = item.roomId.toLowerCase();
  const record: StoredItem = {
    accountId,
    roomId,
    clientMessageId: item.clientMessageId.toLowerCase(),
    content: item.content,
    attachments: readMessageAttachments(item.attachments ?? [])!,
    replyToMessageId: item.replyToMessageId ?? null,
    createdAt: item.createdAt,
    scopeKey: scopeKey(accountId, roomId),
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
        if (isDesktopAccountDeleted(record.accountId)) {
          reject(new Error('Messages cannot be queued for a deleted account.'));
          transaction.abort();
          return;
        }
        if (roomCount >= MAX_DESKTOP_ROOM_OUTBOX_ITEMS || accountCount >= MAX_ACCOUNT_DESKTOP_ROOM_OUTBOX_ITEMS) {
          reject(new DesktopRoomMessageOutboxFullError());
          transaction.abort();
          return;
        }
        const addRequest = store.add(record);
        addRequest.onsuccess = () => resolve();
        addRequest.onerror = () => reject(addRequest.error ?? new Error('The message could not be queued.'));
      };
      const roomRequest = store.index('scopeKey').count(IDBKeyRange.only(record.scopeKey));
      const accountRequest = store.index('accountId').count(IDBKeyRange.only(record.accountId));
      roomRequest.onsuccess = () => { roomCount = roomRequest.result; finish(); };
      roomRequest.onerror = () => reject(roomRequest.error ?? new Error('Queue capacity could not be checked.'));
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

export async function updateDesktopRoomMessageOutboxItem(item: DesktopRoomMessageOutboxItem): Promise<void> {
  if (!hasValidContentAndIds(item) || item.accountId !== item.accountId.toLowerCase() ||
    item.roomId !== item.roomId.toLowerCase() || item.clientMessageId !== item.clientMessageId.toLowerCase() ||
    typeof item.createdAt !== 'string' || item.createdAt.length > 40 || !Number.isFinite(Date.parse(item.createdAt)) ||
    !Number.isSafeInteger(item.attemptCount) || item.attemptCount < 0 ||
    !Number.isSafeInteger(item.nextAttemptAt) || item.nextAttemptAt < 0 ||
    (item.state !== 'queued' && item.state !== 'failed') ||
    (item.lastError !== null && (typeof item.lastError !== 'string' || item.lastError.length > 2_000))) {
    throw new Error('Room message queue state is invalid.');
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
    roomId: item.roomId,
    clientMessageId: item.clientMessageId,
    content: item.content,
    attachments: readMessageAttachments(item.attachments)!,
    replyToMessageId: item.replyToMessageId,
    createdAt: item.createdAt,
    attemptCount: item.attemptCount,
    nextAttemptAt: item.nextAttemptAt,
    state: item.state,
    lastError: item.lastError,
    scopeKey: scopeKey(item.accountId, item.roomId),
  };
  transaction.objectStore(STORE_NAME).put(record);
  await transactionDone(transaction);
}

export async function clearDesktopRoomMessageOutboxForAccount(accountId: string): Promise<void> {
  if (!isRoomMessageClientId(accountId)) throw new Error('Room message account identifier is invalid.');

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
      request.onerror = () => reject(request.error ?? new Error('Room message drafts could not be cleared.'));
    });
    await done;
  } catch (error) {
    await done.catch(() => undefined);
    throw error;
  }
}

export async function removeDesktopRoomMessageOutboxItem(clientMessageId: string): Promise<void> {
  if (!isRoomMessageClientId(clientMessageId)) throw new Error('Room message identifier is invalid.');
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  transaction.objectStore(STORE_NAME).delete(clientMessageId.toLowerCase());
  await transactionDone(transaction);
}
