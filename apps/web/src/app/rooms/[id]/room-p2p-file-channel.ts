const CHUNK = 60 * 1024;
const MAX_FILE = 1024 ** 4;
const MIME = /^video\/(mp4|webm|ogg|quicktime|x-matroska)$/i;
export type PeerFileMetadata = { size: number; mime: string };

function readMeta(value: Record<string, unknown>): PeerFileMetadata | null {
  return typeof value.size === 'number' && Number.isSafeInteger(value.size) && value.size > 0 && value.size <= MAX_FILE &&
    typeof value.mime === 'string' && MIME.test(value.mime) ? { size: value.size, mime: value.mime } : null;
}
function fileMime(file: File): string | null {
  if (MIME.test(file.type)) return file.type.toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase();
  return ext === 'mp4' || ext === 'm4v' ? 'video/mp4' : ext === 'webm' ? 'video/webm' :
    ext === 'ogv' ? 'video/ogg' : ext === 'mov' ? 'video/quicktime' : ext === 'mkv' ? 'video/x-matroska' : null;
}
function parse(text: unknown): Record<string, unknown> | null {
  if (typeof text !== 'string' || text.length > 256) return null;
  try { const v: unknown = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null; }
  catch { return null; }
}
function integer(v: unknown): v is number { return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0; }

export function servePeerFile(channel: RTCDataChannel, file: File, allowed: () => boolean, failed: () => void) {
  const mime = fileMime(file);
  if (!mime || file.size <= 0 || file.size > MAX_FILE) { channel.close(); failed(); return; }
  let inFlight = 0, windowStart = Date.now(), count = 0, closed = false;
  channel.binaryType = 'arraybuffer';
  const close = () => { if (!closed) { closed = true; channel.close(); failed(); } };
  channel.addEventListener('close', close, { once: true });
  const announce = () => {
    if (channel.readyState === 'open') channel.send(JSON.stringify({ type: 'meta', size: file.size, mime }));
  };
  channel.addEventListener('open', announce, { once: true });
  if (channel.readyState === 'open') announce();
  channel.addEventListener('message', (event: MessageEvent) => {
    const request = parse(event.data);
    if (!allowed() || !request || request.type !== 'read' || !integer(request.id) || request.id > 0xffffffff ||
      !integer(request.start) || !integer(request.length) || request.length < 1 || request.length > CHUNK ||
      request.start + request.length > file.size || inFlight >= 8) { close(); return; }
    if (Date.now() - windowStart >= 10000) { windowStart = Date.now(); count = 0; }
    if (++count > 2000 || channel.bufferedAmount > 1024 * 1024) { close(); return; }
    const { id, start, length } = request;
    inFlight++;
    void file.slice(start, start + length).arrayBuffer().then((bytes) => {
      if (closed || !allowed() || channel.readyState !== 'open') { close(); return; }
      const frame = new Uint8Array(4 + bytes.byteLength);
      new DataView(frame.buffer).setUint32(0, id);
      frame.set(new Uint8Array(bytes), 4);
      channel.send(frame.buffer);
    }).catch(close).finally(() => { inFlight--; });
  });
}

type Pending = { length: number; timer: number; resolve(bytes: ArrayBuffer): void; reject(error: Error): void };
export class PeerFileReader {
  private pending = new Map<number, Pending>();
  private nextId = 1;
  private meta: PeerFileMetadata | null = null;
  private closed = false;
  constructor(private readonly channel: RTCDataChannel, private readonly onMeta: (meta: PeerFileMetadata) => void,
    private readonly onClose: () => void) {
    channel.binaryType = 'arraybuffer';
    channel.addEventListener('message', this.message);
    channel.addEventListener('close', this.close);
  }
  private message = (event: MessageEvent) => {
    if (typeof event.data === 'string') {
      const v = parse(event.data), meta = v?.type === 'meta' ? readMeta(v) : null;
      if (!meta || this.meta) { this.close(); return; }
      this.meta = meta; this.onMeta(meta); return;
    }
    if (!(event.data instanceof ArrayBuffer) || event.data.byteLength < 5 || event.data.byteLength > CHUNK + 4) { this.close(); return; }
    const id = new DataView(event.data).getUint32(0), request = this.pending.get(id);
    if (!request || event.data.byteLength !== request.length + 4) { this.close(); return; }
    this.pending.delete(id); window.clearTimeout(request.timer); request.resolve(event.data.slice(4));
  };
  read(start: number, length: number): Promise<ArrayBuffer> {
    if (!this.meta || this.closed || this.channel.readyState !== 'open' || this.pending.size >= 8 ||
      !integer(start) || !integer(length) || length < 1 || length > CHUNK || start + length > this.meta.size)
      return Promise.reject(new Error('Peer range is unavailable.'));
    const id = this.nextId++ >>> 0;
    if (this.pending.has(id)) return Promise.reject(new Error('Peer range limit reached.'));
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => { this.pending.delete(id); reject(new Error('Peer range timed out.')); this.close(); }, 12000);
      this.pending.set(id, { length, timer, resolve, reject });
      try { this.channel.send(JSON.stringify({ type: 'read', id, start, length })); }
      catch { this.close(); }
    });
  }
  close = () => {
    if (this.closed) return;
    this.closed = true;
    this.channel.removeEventListener('message', this.message);
    this.channel.removeEventListener('close', this.close);
    this.channel.close();
    for (const request of this.pending.values()) { window.clearTimeout(request.timer); request.reject(new Error('Peer disconnected.')); }
    this.pending.clear(); this.onClose();
  };
}
