import type WebTorrent from 'webtorrent';
import type { TorrentFile } from 'webtorrent';
import { readMagnetSource } from '../../../../../../packages/contracts/magnet-source';
import { openTorrentRangeBridge, torrentVideoMime } from './room-torrent-range-bridge';

// Never use trackers, web seeds or metadata URLs supplied in a magnet.
const TRACKERS = ['wss://tracker.openwebtorrent.com', 'wss://tracker.btorrent.xyz'];
const METADATA_TIMEOUT_MS = 60_000;

export type TorrentVideoChoice = { index: number; name: string; bytes: number };
type Candidate = { file: TorrentFile; index: number; mime: string };

export class RoomTorrentRuntime {
  private closed = false;
  private client: WebTorrent | null = null;
  private bridge: ReturnType<typeof openTorrentRangeBridge> | null = null;
  private deadline: number | undefined;
  private candidates: Candidate[] = [];

  constructor(private readonly source: string, private readonly ready: (url: string) => void,
    private readonly error: (message: string) => void,
    private readonly choose: (choices: TorrentVideoChoice[]) => void) {}

  select(index: number): void {
    if (this.closed || this.bridge) return;
    const selected = this.candidates.find((candidate) => candidate.index === index);
    if (!selected) { this.fail('The selected torrent video is unavailable.'); return; }
    try {
      this.bridge = openTorrentRangeBridge(selected.file, selected.mime);
      this.candidates = [];
      this.ready(this.bridge.url);
    } catch { this.fail('The torrent video could not be prepared for playback.'); }
  }

  private fail(message: string) {
    if (this.closed) return;
    this.stop();
    this.error(message);
  }

  async start(): Promise<void> {
    const source = readMagnetSource(this.source);
    if (!source) { this.fail('The magnet link is invalid.'); return; }
    if (!window.isSecureContext || !('RTCPeerConnection' in window) || !('serviceWorker' in navigator) ||
        !navigator.serviceWorker.controller || !crypto.randomUUID) {
      this.fail('Torrent playback requires WebRTC and an active service worker in a secure context.'); return;
    }
    try {
      const { default: WebTorrentClient } = await import('webtorrent');
      if (this.closed) return;
      const magnet = new URL(source);
      const indexValue = magnet.searchParams.get('fileIndex');
      const index = indexValue === null ? null : Number(indexValue);
      const hash = magnet.searchParams.get('xt');
      if (!hash) { this.fail('The magnet link is invalid.'); return; }
      // The user's explicit start action permits peer connections and seeding
      // of verified pieces while this playback session remains open.
      const client = new WebTorrentClient({
        maxConns: 20, dht: false, lsd: false, utPex: false, webSeeds: false, natUpnp: false, natPmp: false,
        tracker: { announce: [], rtcConfig: { iceServers: [] } },
      });
      this.client = client;
      client.on('error', () => this.fail('Torrent playback failed. Check the network or try another source.'));
      this.deadline = window.setTimeout(() => this.fail('No torrent metadata was received. The source may have no available WebRTC peers.'), METADATA_TIMEOUT_MS);
      const torrent = client.add('magnet:?xt=' + encodeURIComponent(hash), {
        announce: [...TRACKERS], private: true, deselect: true, destroyStoreOnDestroy: true,
        path: 'watch-torrent-' + crypto.randomUUID(),
      }, (metadata) => {
        if (this.closed) return;
        if (this.deadline !== undefined) window.clearTimeout(this.deadline);
        this.deadline = undefined;
        if (!Array.isArray(metadata.files) || metadata.files.length > 10001) {
          this.fail('The torrent contains too many files.'); return;
        }
        const player = document.createElement('video');
        this.candidates = metadata.files.flatMap((file, fileIndex) => {
          const mime = torrentVideoMime(file.name);
          return mime && player.canPlayType(mime) !== '' && Number.isSafeInteger(file.length) &&
            file.length > 0 && file.length <= 1024 ** 4 ? [{ file, index: fileIndex, mime }] : [];
        });
        if (!this.candidates.length) { this.fail('No supported video was found in this torrent.'); return; }
        if (index !== null) { this.select(index); return; }
        if (this.candidates.length === 1) { this.select(this.candidates[0]!.index); return; }
        this.choose(this.candidates.map(({ file, index: fileIndex }) => ({
          index: fileIndex, name: (file.path || file.name).slice(0, 300), bytes: file.length,
        })));
      });
      torrent.on('error', () => this.fail('Torrent playback failed. Check the network or try another source.'));
    } catch { this.fail('Torrent playback could not be started.'); }
  }

  stop(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.deadline !== undefined) window.clearTimeout(this.deadline);
    this.bridge?.close(); this.bridge = null;
    this.candidates = [];
    const client = this.client; this.client = null;
    if (client) { try { client.destroy(() => undefined); } catch { /* already destroyed */ } }
  }
}
