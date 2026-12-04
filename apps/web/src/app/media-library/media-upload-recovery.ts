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
  lastModified: number;
  updatedAt: number;
  partFingerprints?: SavedPartFingerprint[];
};

export type SavedPartFingerprint = { partNumber: number; sizeBytes: number; sha256: string };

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

async function fingerprint(file: File, accountId: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Secure browser cryptography is unavailable. Use this page over HTTPS.');
  const identity = `${accountId.toLowerCase()}\u0000${file.name}\u0000${file.size}\u0000${file.lastModified}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
}

export async function getOrCreateClientUploadId(file: File, accountId: string): Promise<string> {
  const key = await fingerprint(file, accountId);
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const transactionFinished = transactionDone(transaction);
    const clientUploadId = await new Promise<string>((resolve, reject) => {
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);
      request.onsuccess = () => {
        const existing = request.result as UploadIdentity | undefined;
        if (existing && existing.accountId === accountId.toLowerCase() && existing.fileName === file.name &&
          existing.fileSizeBytes === file.size && existing.lastModified === file.lastModified) {
          resolve(existing.clientUploadId);
          return;
        }
        const nextId = crypto.randomUUID();
        store.put({
          fingerprint: key,
          accountId: accountId.toLowerCase(),
          clientUploadId: nextId,
          fileName: file.name,
          fileSizeBytes: file.size,
          lastModified: file.lastModified,
          updatedAt: Date.now(),
        } satisfies UploadIdentity);
        resolve(nextId);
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
  const database = await openDatabase();
  try {
    const key = await fingerprint(file, accountId);
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const transactionFinished = transactionDone(transaction);
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(key);
    request.onsuccess = () => {
      const existing = request.result as UploadIdentity | undefined;
      const partFingerprints = existing?.accountId === accountId.toLowerCase() && existing.clientUploadId === clientUploadId
        ? existing.partFingerprints
        : undefined;
      store.put({
        fingerprint: key,
        accountId: accountId.toLowerCase(),
        clientUploadId,
        fileName: file.name,
        fileSizeBytes: file.size,
        lastModified: file.lastModified,
        updatedAt: Date.now(),
        partFingerprints,
      } satisfies UploadIdentity);
    };
    request.onerror = () => transaction.abort();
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
  const database = await openDatabase();
  try {
    const key = await fingerprint(file, accountId);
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
