import { HlsPublisher } from './desktop-hls-publisher';
import { createDesktopHlsRelay, readDesktopHlsRelay, stopDesktopHlsRelay, uploadDesktopHlsRelay, type DesktopRelayScope } from './desktop-hls-relay-client';

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) { resolve(); return; }
    const timer = window.setTimeout(done, ms);
    function done() { window.clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); }
    signal.addEventListener('abort', done, { once: true });
  });
}

/** Native authenticated transport owns the session cookie. The encoder only sees media bytes. */
export class DesktopRoomHlsPublisher {
  private readonly abort = new AbortController();
  private relayId: string | null = null;
  private publisher: HlsPublisher | null = null;
  private started = false;

  constructor(private readonly scope: DesktopRelayScope, private readonly stream: MediaStream,
    private readonly onError: (error: Error) => void) {}

  async start(): Promise<string> {
    if (this.started || this.abort.signal.aborted) throw new Error('Relay already started.');
    this.started = true;
    try {
      const { relayId, master } = await createDesktopHlsRelay(this.scope);
      this.relayId = relayId;
      if (this.abort.signal.aborted) { await this.removeRelay(); throw new Error('Relay stopped.'); }
      this.publisher = new HlsPublisher({
        stream: this.stream,
        upload: async (rawName, body, _mime, signal) => {
          const name = rawName.replace(/^\.\//, '');
          for (let attempt = 0; ; attempt++) {
            if (signal.aborted || this.abort.signal.aborted) return;
            try { await uploadDesktopHlsRelay(this.scope, relayId, name, body); return; }
            catch (error) {
              if (signal.aborted || this.abort.signal.aborted) return;
              const status = error && typeof error === 'object' && 'status' in error ? error.status : null;
              const wait = [400, 800, 1500, 2000][attempt];
              if (wait === undefined || (typeof status === 'number' && status < 500)) throw error;
              await delay(wait, this.abort.signal);
            }
          }
        },
        onError: (error) => { if (!this.abort.signal.aborted) { this.onError(error); void this.stop(); } },
      });
      await this.publisher.start();
      const deadline = Date.now() + 15_000;
      while (!this.abort.signal.aborted && Date.now() < deadline) {
        if (await readDesktopHlsRelay(this.scope, relayId)) return master;
        await delay(300, this.abort.signal);
      }
      throw new Error('The HLS relay did not become ready.');
    } catch (error) { await this.stop(); throw error; }
  }

  private async removeRelay() {
    const id = this.relayId;
    this.relayId = null;
    if (id) await stopDesktopHlsRelay(this.scope, id).catch(() => undefined);
  }

  async stop() {
    this.abort.abort();
    const publisher = this.publisher;
    this.publisher = null;
    if (publisher) await publisher.stop();
    await this.removeRelay();
  }
}
