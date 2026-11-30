export function normalizeMediaUrl(value: unknown): string | null {
  if (
    typeof value !== 'string' || new TextEncoder().encode(value).byteLength > 2_048 ||
    /[\u0000-\u001f\u007f-\u009f]/u.test(value)
  ) return null;
  try {
    const url = new URL(value);
    if (!url.hostname || url.username || url.password) return null;
    if (url.protocol === 'https:') return url.toString();
    return process.env.NODE_ENV === 'development' && url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

export function isPlainMediaTitle(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value === value.trim() &&
    Array.from(value).length <= 120 && new TextEncoder().encode(value).byteLength <= 480 &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(value);
}
