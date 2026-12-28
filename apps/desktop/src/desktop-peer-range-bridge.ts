import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { PeerFileMetadata, PeerFileReader } from './desktop-peer-file-channel';

type RangeRequest = { capability: string; requestId: string; start: number; length: number };
const CHUNK = 60 * 1024;
const TOKEN = /^[a-f0-9]{64}$/;

function encode(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return btoa(binary);
}

/** Native media requests are answered only for the current peer capability. */
export async function openPeerRangeBridge(reader: PeerFileReader, meta: PeerFileMetadata) {
  let capability: string | null = null;
  let active = true;
  let queued = 0;
  let work = Promise.resolve();
  const unlisten = await listen<RangeRequest>('desktop-peer-range-request', ({ payload }) => {
    if (!active || !capability || !payload || payload.capability !== capability || !TOKEN.test(payload.requestId) ||
      !Number.isSafeInteger(payload.start) || payload.start < 0 || !Number.isSafeInteger(payload.length) ||
      payload.length < 1 || payload.length > CHUNK * 8 || payload.start + payload.length > meta.size || queued >= 8) return;
    queued++;
    work = work.then(async () => {
      if (!active) return;
      const requests: Promise<ArrayBuffer>[] = [];
      for (let offset = 0; offset < payload.length; offset += CHUNK)
        requests.push(reader.read(payload.start + offset, Math.min(CHUNK, payload.length - offset)));
      const chunks = await Promise.all(requests);
      if (!active || !capability) return;
      const bytes = new Uint8Array(payload.length);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(new Uint8Array(chunk), offset); offset += chunk.byteLength; }
      await invoke('desktop_respond_peer_range', { capability, requestId: payload.requestId, data: encode(bytes) });
    }).catch(() => { /* The native request times out or the peer closes. */ }).finally(() => { queued--; });
  });
  try {
    const result: unknown = await invoke('desktop_open_peer_range', meta);
    if (!result || typeof result !== 'object' || !('capability' in result) || typeof result.capability !== 'string' ||
      !TOKEN.test(result.capability) || !('url' in result) || typeof result.url !== 'string' ||
      !['http://watch-peer.localhost/' + result.capability, 'watch-peer://localhost/' + result.capability].includes(result.url))
      throw new Error('Invalid desktop peer range bridge.');
    capability = result.capability;
    const url = result.url;
    return { url, close() {
      if (!active) return;
      active = false;
      unlisten();
      if (capability) void invoke('desktop_close_peer_range', { capability }).catch(() => undefined);
    } };
  } catch (error) {
    active = false;
    unlisten();
    throw error;
  }
}
