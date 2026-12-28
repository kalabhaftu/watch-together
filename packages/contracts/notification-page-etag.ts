/** Opaque, account- and query-bound validators issued by the API. */
export function isNotificationPageEtag(value: unknown): value is string {
  return typeof value === 'string' && /^"n1\.[0-9a-f]{64}\.[0-9a-f]{64}"$/.test(value);
}

export function notificationPageScope(value: string): string | null {
  return isNotificationPageEtag(value) ? value.slice(4, 68) : null;
}
