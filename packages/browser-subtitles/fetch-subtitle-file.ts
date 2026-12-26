import { MAX_SUBTITLE_FILE_BYTES } from '../contracts/subtitles';

const SUBTITLE_REQUEST_TIMEOUT_MS = 15_000;

/** Fetch only an explicitly selected subtitle directly from the user's device. */
export async function fetchSubtitleFile(value: string, signal: AbortSignal): Promise<File> {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('Enter a valid HTTPS subtitle URL.');
  }
  const hostname = url.hostname.toLowerCase();
  const name = url.pathname.split('/').pop() ?? '';
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash ||
    hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') ||
    hostname.startsWith('[') || /^\d+(?:\.\d+){3}$/.test(hostname) ||
    !/^[^/]{1,180}\.(?:srt|vtt)$/i.test(name) || value.length > 2048) {
    throw new Error('Use a public HTTPS URL ending in .srt or .vtt without credentials or a fragment.');
  }

  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, SUBTITLE_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      redirect: 'error', cache: 'no-store', mode: 'cors',
    });
    if (!response.ok || !response.body) throw new Error('The subtitle server did not return a file.');
    const length = response.headers.get('content-length');
    if (length && Number(length) > MAX_SUBTITLE_FILE_BYTES) {
      await response.body.cancel();
      throw new Error('Subtitle files must be 5 MB or smaller.');
    }
    const reader = response.body.getReader();
    const chunks: ArrayBuffer[] = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        size += chunk.byteLength;
        if (size > MAX_SUBTITLE_FILE_BYTES) {
          await reader.cancel();
          throw new Error('Subtitle files must be 5 MB or smaller.');
        }
        chunks.push(new Uint8Array(chunk).buffer);
      }
    } finally {
      reader.releaseLock();
    }
    return new File(chunks, name, { type: 'text/plain' });
  } catch (error) {
    if (error instanceof TypeError || controller.signal.aborted) {
      throw new Error('Could not load subtitles. The server must allow cross-origin requests and respond within 15 seconds.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}
