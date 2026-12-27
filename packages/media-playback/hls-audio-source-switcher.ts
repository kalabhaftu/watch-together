/** Preserve the local clock and paused state when switching first-party VOD sources. */
export class HlsAudioSourceSwitcher {
  private cancelPending: (() => void) | null = null;
  private pending: { time: number; paused: boolean; rate: number } | null = null;

  constructor(private readonly player: { loadSource(url: string): void }, private readonly video: HTMLVideoElement) {}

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
      this.video.currentTime = Number.isFinite(this.video.duration)
        ? Math.min(snapshot.time, this.video.duration) : snapshot.time;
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
