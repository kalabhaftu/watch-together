/** Returns only a configured public origin suitable for a native gateway connection. */
export function sharedBrowserGatewayPublicOrigin(): string | null {
  const raw = process.env.SHARED_BROWSER_GATEWAY_PUBLIC_ORIGIN?.trim() ?? '';
  // Check the original spelling before URL normalizes paths, backslashes or empty queries.
  if (!/^https?:\/\/[^\s/?#\\@]+\/?$/iu.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname.toLowerCase());
  if (url.protocol !== 'https:' && !(process.env.NODE_ENV === 'development' && loopback && url.protocol === 'http:')) {
    return null;
  }
  if (!url.hostname || url.username || url.password || url.search || url.hash || url.pathname !== '/') return null;
  return url.origin;
}
