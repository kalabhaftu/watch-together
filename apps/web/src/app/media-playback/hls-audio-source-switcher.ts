import type Hls from 'hls.js';

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const FIRST_PARTY_MASTER = new RegExp(`^/api/(?:media-library/${ID}|room-media/${ID}/${ID})/hls/master\\.m3u8$`, 'i');
const AUDIO_PATH = /^\/(?:240p|480p|720p|1080p)\/audio_(\d+)\.m3u8$/;

/** Accept only the separate VOD audio playlists emitted by our own processor. */
export function firstPartyAudioSources(masterUrl: string, tracks: readonly { id: number; url: string }[]): Map<number, string> {
  const sources = new Map<number, string>();
  try {
    const master = new URL(masterUrl, window.location.origin);
    if (master.origin !== window.location.origin || master.search || master.hash || !FIRST_PARTY_MASTER.test(master.pathname)) return sources;
    const prefix = master.pathname.slice(0, -'master.m3u8'.length);
    for (const track of tracks) {
      const url = new URL(track.url, master);
      if (url.origin !== master.origin || url.search || url.hash || !url.pathname.startsWith(prefix)) continue;
      const match = AUDIO_PATH.exec(`/${url.pathname.slice(prefix.length)}`);
      if (match && Number(match[1]) === track.id) sources.set(track.id, url.href);
    }
  } catch { /* External or malformed sources do not support this mode. */ }
  return sources;
}

/** Preserve the local clock and paused state when changing a first-party VOD source. */
export class HlsAudioSourceSwitcher {
  private cancelPending: (() => void) | null = null;
  private pending: { time: number; paused: boolean; rate: number } | null = null;

  constructor(private readonly player: Hls, private readonly video: HTMLVideoElement) {}

  switchTo(url: string, onTimeout: () => void): void {
    const snapshot = this.pending ?? {
      time: Number.isFinite(this.video.currentTime) ? this.video.currentTime : 0,
      paused: this.video.paused,
      rate: this.video.playbackRate,
    };
    this.cancelPending?.();
    this.pending = snapshot;
    const finish = () => {
      this.cancelPending?.();
      this.pending = null;
      if (Number.isFinite(this.video.duration)) this.video.currentTime = Math.min(snapshot.time, this.video.duration);
      else this.video.currentTime = snapshot.time;
      this.video.playbackRate = snapshot.rate;
      if (snapshot.paused) this.video.pause();
      else void this.video.play().catch(() => undefined);
    };
    const timer = window.setTimeout(() => {
      this.cancelPending?.();
      onTimeout();
      if (!this.cancelPending) this.pending = null;
    }, 20_000);
    this.video.addEventListener('loadedmetadata', finish, { once: true });
    this.cancelPending = () => {
      window.clearTimeout(timer);
      this.video.removeEventListener('loadedmetadata', finish);
      this.cancelPending = null;
    };
    this.player.loadSource(url);
  }

  dispose(): void {
    this.cancelPending?.();
    this.pending = null;
  }
}
