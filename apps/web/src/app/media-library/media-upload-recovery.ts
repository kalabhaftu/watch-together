import { getMediaFileFingerprint, type SavedPartFingerprint } from './media-file-fingerprint';

const DATABASE_NAME = 'watch-private-media-uploads';
const DATABASE_VERSION = 2;
const STORE_NAME = 'client-upload-identities';
const CLIENT_ID_INDEX = 'clientUploadId';

type UploadIdentity = {
  fingerprint: string;
  accountId: string;
  clientUploadId: string;
  fileName: string;
  fileSizeBytes: number;
  updatedAt: number;
  partFingerprints?: SavedPartFingerprint[];
};

export type { SavedPartFingerprint } from './media-file-fingerprint';

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('This browser does not support resumable upload storage.'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = (event) => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'fingerprint' });
        store.createIndex(CLIENT_ID_INDEX, 'clientUploadId', { unique: true });
      } else if (event.oldVersion < 2) {
        request.transaction?.objectStore(STORE_NAME).clear();
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Resumable upload storage could not be opened.'));
    request.onblocked = () => reject(new Error('Resumable upload storage is busy in another tab.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Resumable upload storage failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Resumable upload storage was interrupted.'));
  });
}

export async function getOrCreateClientUploadId(file: File, accountId: string): Promise<string> {
  const identity = await getMediaFileFingerprint(file, accountId);
  const key = identity.key;
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const transactionFinished = transactionDone(transaction);
    const clientUploadId = await new Promise<string>((resolve, reject) => {
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);
      request.onsuccess = () => {
        const existing = request.result as UploadIdentity | undefined;
        const clientUploadId = identity.clientUploadId;
        if (existing?.clientUploadId === clientUploadId && existing.accountId === accountId.toLowerCase() &&
          existing.fileName === file.name && existing.fileSizeBytes === file.size) {
          store.put({ ...existing, partFingerprints: identity.partFingerprints, updatedAt: Date.now() });
          resolve(clientUploadId);
          return;
        }
        store.put({
          fingerprint: key,
          accountId: accountId.toLowerCase(),
          clientUploadId,
          fileName: file.name,
          fileSizeBytes: file.size,
          updatedAt: Date.now(),
          partFingerprints: identity.partFingerprints,
        } satisfies UploadIdentity);
        resolve(clientUploadId);
      };
      request.onerror = () => reject(request.error ?? new Error('The previous upload identity could not be read.'));
    });
    await transactionFinished;
    return clientUploadId;
  } finally {
    database.close();
  }
}

export async function rememberClientUploadId(file: File, accountId: string, clientUploadId: string): Promise<void> {
  const identity = await getMediaFileFingerprint(file, accountId);
  if (clientUploadId !== identity.clientUploadId || clientUploadId !== await getOrCreateClientUploadId(file, accountId)) {
    throw new Error('The upload session does not match this file content.');
  }
  const database = await openDatabase();
  try {
    const key = identity.key;
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const transactionFinished = transactionDone(transaction);
    const store = transaction.objectStore(STORE_NAME);
    store.put({
      fingerprint: key,
      accountId: accountId.toLowerCase(),
      clientUploadId,
      fileName: file.name,
      fileSizeBytes: file.size,
      updatedAt: Date.now(),
      partFingerprints: identity.partFingerprints,
    } satisfies UploadIdentity);
    await transactionFinished;
  } finally {
    database.close();
  }
}

export async function readClientUploadPartFingerprints(accountId: string, clientUploadId: string): Promise<SavedPartFingerprint[]> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const transactionFinished = transactionDone(transaction);
    const request = transaction.objectStore(STORE_NAME).index(CLIENT_ID_INDEX).get(clientUploadId);
    const value = await new Promise<UploadIdentity | undefined>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result as UploadIdentity | undefined);
      request.onerror = () => reject(request.error ?? new Error('Saved upload fingerprints could not be read.'));
    });
    await transactionFinished;
    return value?.accountId === accountId.toLowerCase() && Array.isArray(value.partFingerprints) ? value.partFingerprints : [];
  } finally {
    database.close();
  }
}

export async function rememberClientUploadPart(
  file: File,
  accountId: string,
  clientUploadId: string,
  partFingerprint: SavedPartFingerprint,
): Promise<void> {
  const identity = await getMediaFileFingerprint(file, accountId);
  if (clientUploadId !== identity.clientUploadId) {
    throw new Error('The upload session does not match this file content.');
  }
  const database = await openDatabase();
  try {
    const key = identity.key;
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const transactionFinished = transactionDone(transaction);
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(key);
    request.onsuccess = () => {
      const existing = request.result as UploadIdentity | undefined;
      if (!existing || existing.accountId !== accountId.toLowerCase() || existing.clientUploadId !== clientUploadId) {
        transaction.abort();
        return;
      }
      const fingerprints = Array.isArray(existing.partFingerprints) ? existing.partFingerprints : [];
      const prior = fingerprints.find((part) => part.partNumber === partFingerprint.partNumber);
      if (prior && (prior.sizeBytes !== partFingerprint.sizeBytes || prior.sha256 !== partFingerprint.sha256)) {
        transaction.abort();
        return;
      }
      if (!prior) fingerprints.push(partFingerprint);
      fingerprints.sort((left, right) => left.partNumber - right.partNumber);
      store.put({ ...existing, partFingerprints: fingerprints, updatedAt: Date.now() });
    };
    request.onerror = () => transaction.abort();
    await transactionFinished;
  } finally {
    database.close();
  }
}

export async function forgetClientUploadId(accountId: string, clientUploadId: string): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const transactionFinished = transactionDone(transaction);
    const index = transaction.objectStore(STORE_NAME).index(CLIENT_ID_INDEX);
    const request = index.openCursor(IDBKeyRange.only(clientUploadId));
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor && (cursor.value as UploadIdentity).accountId === accountId.toLowerCase()) cursor.delete();
    };
    await transactionFinished;
  } finally {
    database.close();
  }
}
