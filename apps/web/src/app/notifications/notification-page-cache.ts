import { isNotificationPageEtag, notificationPageScope } from '../../../../../packages/contracts/notification-page-etag';

export class NotificationRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'NotificationRequestError';
  }
}

type Entry = { etag: string; value: unknown };
const entries = new Map<string, Entry>();
const MAX_ENTRIES = 8;
const SESSION_CHANGE_KEY = 'watch:notification-session-change';
let scope: string | null = null;
let generation = 0;
let listening = false;

function clear() {
  entries.clear();
  scope = null;
  generation++;
}

function listen() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener('storage', (event) => {
    if (event.key === SESSION_CHANGE_KEY || event.key === null) clear();
  });
}

// Only a change signal crosses tabs. Notification data and account identifiers stay in memory.
export function clearNotificationPageCache(sessionChanged = false) {
  listen();
  clear();
  if (sessionChanged && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SESSION_CHANGE_KEY, `${Date.now()}:${Math.random()}`);
    } catch {
      // The next authenticated response still detects an account change.
    }
  }
}

export async function loadConditionalNotificationPage<T>(path: string, read: (value: unknown) => T | null): Promise<T> {
  listen();
  const started = generation;
  const startingScope = scope;
  const entry = entries.get(path);
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15_000),
      headers: entry ? { 'If-None-Match': entry.etag } : undefined,
    });
  } catch {
    throw new NotificationRequestError('The notifications service could not be reached. Try again shortly.', 0);
  }
  if (response.status === 401) {
    clearNotificationPageCache();
    throw new NotificationRequestError('Sign in to view notifications.', 401);
  }
  if (started !== generation) throw new NotificationRequestError('The account session changed. Refresh notifications.', 409);
  const etag = response.headers.get('etag');
  if (response.status === 304) {
    const value = entry && etag === entry.etag ? read(entry.value) : null;
    if (value === null) throw new NotificationRequestError('The notifications service returned an unexpected response.', 502);
    entries.delete(path);
    entries.set(path, entry!);
    return value;
  }
  if (!response.ok) throw new NotificationRequestError('The notifications service is temporarily unavailable.', response.status);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new NotificationRequestError('The notifications service returned an unexpected response.', 502);
  }
  const value = read(payload);
  if (value === null) throw new NotificationRequestError('The notifications service returned an unexpected response.', 502);
  // A sign-out or another account response may have arrived while the body was read.
  if (started !== generation) throw new NotificationRequestError('The account session changed. Refresh notifications.', 409);
  if (isNotificationPageEtag(etag)) {
    const nextScope = notificationPageScope(etag);
    if (startingScope === null && scope !== null && scope !== nextScope) {
      throw new NotificationRequestError('The account session changed. Refresh notifications.', 409);
    }
    if (scope !== null && scope !== nextScope) clear();
    scope = nextScope;
    entries.delete(path);
    entries.set(path, { etag, value: payload });
    while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!);
  } else {
    entries.delete(path);
  }
  return value;
}
