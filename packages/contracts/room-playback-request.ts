const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Undefined means an older client omitted the ID. Null means it was invalid. */
export function readPlaybackRequestId(value: unknown): string | null | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const id = (value as Record<string, unknown>).requestId;
  if (id === undefined) return undefined;
  return typeof id === 'string' && REQUEST_ID.test(id) ? id.toLowerCase() : null;
}
