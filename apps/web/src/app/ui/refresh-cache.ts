// In-memory only. Callers scope private entries to the verified viewer ID.
const entries = new Map<string, { value: unknown; savedAt: number }>();
const MAX_ENTRIES = 80;
const MAX_AGE_MS = 2 * 60_000;

export function readRefreshCache<T>(key: string): T | undefined {
  const entry = entries.get(key);
  if (!entry || Date.now() - entry.savedAt > MAX_AGE_MS) {
    entries.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function writeRefreshCache<T>(key: string, value: T): void {
  entries.delete(key);
  entries.set(key, { value, savedAt: Date.now() });
  if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!);
}

export function clearRefreshCache(key: string): void {
  entries.delete(key);
}
