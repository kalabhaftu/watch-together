import { MAX_ROOM_QUEUE_IMPORT_ITEMS } from '../contracts/room-queue-import';

const MAX_LIST_BYTES = MAX_ROOM_QUEUE_IMPORT_ITEMS * 2_050;
const REQUEST_TIMEOUT_MS = 15_000;
const SPECIAL_SUFFIX = /(?:^|\.)(?:localhost|local|localdomain|internal|lan|home|corp|private|intranet|test|invalid|example|onion|arpa)$/i;

/** Validate the URL without sending it to the application server. */
function publicHttpsUrl(value: string): URL {
  let url: URL;
  const input = value.trim();
  try { url = new URL(input); }
  catch { throw new Error('Enter a public HTTPS text-list URL.'); }
  const hostname = url.hostname.toLowerCase();
  const labels = hostname.split('.');
  if (input.length > 2_048 || /[\u0000-\u001f\u007f]/u.test(input) || url.protocol !== 'https:' ||
    url.username || url.password || url.port || url.hash || hostname.startsWith('[') ||
    /^\d+(?:\.\d+){3}$/.test(hostname) || labels.length < 2 || SPECIAL_SUFFIX.test(hostname) ||
    labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) ||
    !/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/i.test(labels.at(-1) ?? '')) {
    throw new Error('Use a public HTTPS URL without credentials, a port or a fragment.');
  }
  return url;
}

/** Fetch an explicitly selected list from the user's browser for preview. */
export async function fetchQueueUrlList(value: string, signal: AbortSignal): Promise<string> {
  const url = publicHttpsUrl(value);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) abort();
  else signal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      redirect: 'error', cache: 'no-store', mode: 'cors',
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error('The server did not return a text list.');
    }
    const contentType = response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
    const length = response.headers.get('content-length');
    if ((contentType && !['text/plain', 'text/uri-list', 'application/octet-stream'].includes(contentType)) ||
      (length !== null && Number(length) > MAX_LIST_BYTES)) {
      await response.body.cancel().catch(() => undefined);
      throw new Error('Use a plain text list no larger than 41,000 bytes.');
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let size = 0;
    let text = '';
    try {
      for (;;) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        size += chunk.byteLength;
        if (size > MAX_LIST_BYTES) {
          await reader.cancel().catch(() => undefined);
          throw new Error('The text list is too large.');
        }
        try { text += decoder.decode(chunk, { stream: true }); }
        catch {
          await reader.cancel().catch(() => undefined);
          throw new Error('The text list must use UTF-8 encoding.');
        }
      }
      try { text += decoder.decode(); }
      catch { throw new Error('The text list must use UTF-8 encoding.'); }
    } finally { reader.releaseLock(); }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text)) {
      throw new Error('The list contains invalid text characters.');
    }
    const lines = text.split(/\r?\n/u).filter((line) => line.trim().length > 0);
    if (!lines.length || lines.length > MAX_ROOM_QUEUE_IMPORT_ITEMS) {
      throw new Error(`The list must contain 1–${MAX_ROOM_QUEUE_IMPORT_ITEMS} links.`);
    }
    return text;
  } catch (error) {
    if (error instanceof TypeError || controller.signal.aborted) {
      throw new Error('Could not load the list. The server must allow cross-origin requests and respond within 15 seconds.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}
