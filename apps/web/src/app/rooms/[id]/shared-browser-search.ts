import { normalizeSharedBrowserAddress } from './shared-browser-remote-navigation';

export type BrowserSearchProvider = 'duckduckgo' | 'google';

export function browserDestination(value: string, provider: BrowserSearchProvider): string | null {
  const input = value.trim();
  if (!input || /[\u0000-\u001f\u007f]/u.test(input)) return null;
  if (/^[a-z][a-z\d+.-]*:/iu.test(input)) return normalizeSharedBrowserAddress(input);
  if (/^(?:[a-z\d-]+\.)+[a-z]{2,}(?:[/?#]|$)/iu.test(input)) {
    return normalizeSharedBrowserAddress('https://' + input);
  }
  const search = new URL(provider === 'google' ? 'https://www.google.com/search' : 'https://duckduckgo.com/');
  search.searchParams.set('q', input);
  return normalizeSharedBrowserAddress(search.href);
}
