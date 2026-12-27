import {
  PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM,
  readLocalFileName,
  readPlaybackSource,
  type PlaybackSource,
} from '../../../../../packages/contracts/room-playback';

export type SelectedLocalPlaybackFile = { file: File; source: PlaybackSource };

export type StoredLocalPlaybackFile = {
  roomId: string;
  selection: SelectedLocalPlaybackFile;
};

type StoredLocalPlaybackRecord = {
  roomId: string;
  source: PlaybackSource;
  file: Blob;
  fileName: string;
  fileType: string;
  fileLastModified: number;
};

const DATABASE_NAME = 'watch-local-file-playback';
const DATABASE_VERSION = 1;
const STORE_NAME = 'files';
const ROOM_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const LOCAL_FILE_PLAYBACK_CLEARED_EVENT = 'watch:local-file-playback-cleared';
const CLEARED_SESSION_PREFIXES = ['watch:room-media:', 'watch:host-streaming:', 'watch:room-youtube-unloaded:'];

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Local file storage is unavailable in this browser.'));
  if (databasePromise) return databasePromise;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'roomId' });
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        databasePromise = null;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error('Local file storage could not be opened.'));
    request.onblocked = () => reject(new Error('Local file storage is busy in another tab.'));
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
    transaction.onerror = () => reject(transaction.error ?? new Error('Local file storage failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Local file storage was interrupted.'));
  });
}

function readStoredRecord(value: unknown): StoredLocalPlaybackRecord | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Partial<StoredLocalPlaybackRecord>;
  if (typeof record.roomId !== 'string' || !ROOM_ID_PATTERN.test(record.roomId)) return null;
  const source = readPlaybackSource(record.source);
  if (!source || source.kind !== 'local-file' || source.fingerprint.algorithm !== PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM) {
    return null;
  }
  if (typeof Blob === 'undefined' || !(record.file instanceof Blob) || record.file.size < 1) return null;
  if (typeof record.fileName !== 'string' || record.fileName.length < 1 || record.fileName.length > 1_024) return null;
  const fileType = typeof record.fileType === 'string' && record.fileType.length <= 255 ? record.fileType : '';
  const fileLastModified = typeof record.fileLastModified === 'number' && Number.isFinite(record.fileLastModified)
    ? record.fileLastModified
    : Date.now();
  return {
    roomId: record.roomId,
    source,
    file: record.file,
    fileName: record.fileName,
    fileType,
    fileLastModified,
  };
}

function toSelection(record: StoredLocalPlaybackRecord): SelectedLocalPlaybackFile {
  const file = record.file instanceof File
    ? record.file
    : new File([record.file], record.fileName, { type: record.fileType, lastModified: record.fileLastModified });
  const fileName = readLocalFileName(file.name);
  const source = record.source.kind === 'local-file' && fileName
    ? { ...record.source, fileName }
    : record.source;
  return { file, source };
}

export async function readAllStoredLocalFiles(): Promise<StoredLocalPlaybackFile[]> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readonly');
  const request = transaction.objectStore(STORE_NAME).getAll();
  const done = transactionDone(transaction);
  const values = await new Promise<unknown[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as unknown[]);
    request.onerror = () => reject(request.error ?? new Error('Local file storage could not be read.'));
  });
  await done;
  return values
    .map(readStoredRecord)
    .filter((record): record is StoredLocalPlaybackRecord => record !== null)
    .map((record) => ({ roomId: record.roomId, selection: toSelection(record) }));
}

export async function writeStoredLocalFile(roomId: string, selection: SelectedLocalPlaybackFile): Promise<void> {
  if (!ROOM_ID_PATTERN.test(roomId) || selection.source.kind !== 'local-file' || selection.file.size < 1) return;
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const record: StoredLocalPlaybackRecord = {
    roomId,
    source: selection.source,
    file: selection.file,
    fileName: selection.file.name,
    fileType: selection.file.type,
    fileLastModified: selection.file.lastModified,
  };
  transaction.objectStore(STORE_NAME).put(record);
  await transactionDone(transaction);
}

export async function deleteStoredLocalFile(roomId: string): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  transaction.objectStore(STORE_NAME).delete(roomId);
  await transactionDone(transaction);
}

export async function clearStoredLocalFiles(): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  transaction.objectStore(STORE_NAME).clear();
  await transactionDone(transaction);
}

/** Removes per-tab playback markers so a signed-out or deleted account leaves no local room state. */
export function clearRememberedPlaybackMarkers(): void {
  if (typeof window === 'undefined') return;
  try {
    for (let index = window.sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = window.sessionStorage.key(index);
      if (key && CLEARED_SESSION_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    // Session storage may be unavailable in private or restricted browsing contexts.
  }
}

/** Clears selected local files and room playback markers on this device after sign-out or account deletion. */
export async function clearLocalPlaybackSessionDataOnThisDevice(): Promise<boolean> {
  if (typeof window !== 'undefined') {
    clearRememberedPlaybackMarkers();
    window.dispatchEvent(new Event(LOCAL_FILE_PLAYBACK_CLEARED_EVENT));
  }
  try {
    await clearStoredLocalFiles();
    return true;
  } catch {
    return false;
  }
}
