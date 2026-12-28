import { roomHlsFileType } from '../../../../../../packages/contracts/room-hls-relay';
import { HlsPublisher } from './hls-publisher';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RETRY_DELAYS = [400, 800, 1_500, 2_000];

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) { resolve(); return; }
    const timer = window.setTimeout(done, ms);
    function done() {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    }
    signal.addEventListener('abort', done, { once: true });
  });
}

/** A room-owner publisher using the authenticated, same-origin HLS relay. */
export class RoomHlsRelayPublisher {
  private publisher: HlsPublisher | null = null;
  private sessionId: string | null = null;
  private stopped = false;
  private starting = false;
  private readonly abort = new AbortController();

  constructor(private readonly roomId: string, private readonly stream: MediaStream,
    private readonly onError?: (error: Error) => void) {
    if (!UUID.test(roomId)) throw new Error('Invalid room identifier.');
  }

  private base() { return `/api/room-hls/${this.roomId.toLowerCase()}`; }

  async start(): Promise<string> {
    if (this.stopped || this.starting || this.publisher || this.sessionId) throw new Error('HLS publisher already started.');
    this.starting = true;
    try {
    const response = await fetch(this.base(), { method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: this.abort.signal });
    if (!response.ok) throw new Error('HLS relay is unavailable.');
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object' || !('sessionId' in data) ||
      typeof data.sessionId !== 'string' || !UUID.test(data.sessionId)) throw new Error('Invalid HLS relay session.');
    this.sessionId = data.sessionId;
    if (this.stopped) { await this.removeSession(); throw new Error('HLS publisher stopped.'); }
    const sessionId = this.sessionId;
    this.publisher = new HlsPublisher({
      stream: this.stream,
      upload: async (rawName, body, _mime, signal) => {
        const name = rawName.replace(/^\.\//, '');
        if (!roomHlsFileType(name)) throw new Error('Invalid HLS file name.');
        for (let attempt = 0; ; attempt++) {
          if (signal.aborted) return;
          try {
            const result = await fetch(`${this.base()}/${sessionId}/${name}`, {
              method: 'PUT', credentials: 'same-origin', cache: 'no-store', signal,
              headers: { 'Content-Type': 'application/octet-stream' }, body,
            });
            if (result.ok) return;
            if (![502, 503, 504].includes(result.status)) throw new Error('HLS upload rejected.');
          } catch (error) {
            if (signal.aborted) return;
            if (error instanceof Error && error.message === 'HLS upload rejected.') throw error;
          }
          const wait = RETRY_DELAYS[attempt];
          if (wait === undefined) throw new Error('HLS upload failed.');
          await delay(wait, signal);
        }
      },
      onError: (error) => { this.onError?.(error); void this.stop(); },
    });
    await this.publisher.start();
    const master = `${this.base()}/${sessionId}/master.m3u8`;
    const deadline = Date.now() + 15_000;
    while (!this.stopped && Date.now() < deadline) {
      const ready = await fetch(master, { credentials: 'same-origin', cache: 'no-store', signal: this.abort.signal });
      await ready.body?.cancel();
      if (ready.ok) return master;
      if (ready.status !== 404) break;
      await delay(300, this.abort.signal);
    }
    throw new Error('HLS relay did not become ready.');
    } catch (error) {
      await this.stop();
      throw error;
    } finally {
      this.starting = false;
    }
  }

  private async removeSession() {
    const id = this.sessionId;
    this.sessionId = null;
    if (id) await fetch(`${this.base()}/${id}`, {
      method: 'DELETE', credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(5_000),
    }).catch(() => undefined);
  }

  async stop() {
    this.stopped = true;
    this.abort.abort();
    const publisher = this.publisher;
    this.publisher = null;
    if (publisher) await publisher.stop();
    await this.removeSession();
  }
}
