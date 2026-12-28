import type { PeerFileMetadata, PeerFileReader } from './room-p2p-file-channel';

const PREFIX = '/__watch_p2p/';
const CHUNK = 60 * 1024;

export async function openPeerRangeBridge(reader: PeerFileReader, meta: PeerFileMetadata) {
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !navigator.serviceWorker.controller || !crypto.randomUUID)
    throw new Error('Peer playback requires a secure context and an active service worker.');
  const token = crypto.randomUUID();
  let active = true;
  const ports = new Set<MessagePort>();
  function onMessage(event: MessageEvent) {
    const message = event.data as { type?: unknown; token?: unknown; start?: unknown; length?: unknown };
    const port = event.ports[0];
    if (!active || !port || !message || message.type !== 'watch:p2p-range' || message.token !== token) return;
    if (message.start === undefined && message.length === undefined) { port.postMessage({ meta }); port.close(); return; }
    const { start, length } = message;
    if (typeof start !== 'number' || !Number.isSafeInteger(start) || start < 0 ||
      typeof length !== 'number' || !Number.isSafeInteger(length) || length < 1 || length > CHUNK ||
      start + length > meta.size || ports.size >= 8) { port.postMessage({ error: true }); port.close(); return; }
    ports.add(port);
    void reader.read(start, length).then((bytes) => {
      if (active) port.postMessage({ bytes }, [bytes]);
    }).catch(() => { if (active) port.postMessage({ error: true }); }).finally(() => { ports.delete(port); port.close(); });
  }
  navigator.serviceWorker.addEventListener('message', onMessage);
  return { url: `${PREFIX}${token}`, close() {
    active = false; navigator.serviceWorker.removeEventListener('message', onMessage);
    for (const port of ports) { try { port.postMessage({ error: true }); port.close(); } catch { /* closed */ } }
    ports.clear();
  } };
}
