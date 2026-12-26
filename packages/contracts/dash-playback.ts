/** Recognize DASH manifests by their URL path, ignoring query strings and fragments. */
export function isDashMediaSourceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.pathname.toLowerCase().endsWith('.mpd');
  } catch {
    return false;
  }
}
