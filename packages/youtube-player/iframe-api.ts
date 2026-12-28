export type YouTubePlayerStateEvent = { target: YouTubePlayer; data: number };
export type YouTubePlayerErrorEvent = { target: YouTubePlayer; data: number };

export type YouTubePlayer = {
  destroy(): void;
  getAvailablePlaybackRates(): number[];
  getCurrentTime(): number;
  getDuration(): number;
  getVolume(): number;
  getPlaybackRate(): number;
  getPlayerState(): number;
  isMuted(): boolean;
  mute(): void;
  pauseVideo(): void;
  playVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setLoop(loop: boolean): void;
  setPlaybackRate(rate: number): void;
  setVolume(volume: number): void;
  unMute(): void;
};

export type YouTubePlayerApi = {
  Player: new (
    iframe: HTMLIFrameElement,
    options: {
      host?: string;
      events: {
        onReady(event: { target: YouTubePlayer }): void;
        onStateChange(event: YouTubePlayerStateEvent): void;
        onPlaybackRateChange(event: YouTubePlayerStateEvent): void;
        onAutoplayBlocked(event: { target: YouTubePlayer }): void;
        onError(event: YouTubePlayerErrorEvent): void;
      };
    },
  ) => YouTubePlayer;
};

declare global {
  interface Window {
    YT?: YouTubePlayerApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const API_READY_TIMEOUT_MS = 15_000;
let apiPromise: Promise<YouTubePlayerApi> | null = null;

export class YouTubeApiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'YouTubeApiUnavailableError';
  }
}

export function loadYouTubeIframeApi(): Promise<YouTubePlayerApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<YouTubePlayerApi>((resolve, reject) => {
    const priorReady = window.onYouTubeIframeAPIReady;
    const script = document.querySelector<HTMLScriptElement>('script[data-watch-youtube-api]') ?? document.createElement('script');
    let readyTimeout = 0;
    let onReady: () => void;
    const restoreCallback = () => {
      if (window.onYouTubeIframeAPIReady === onReady) window.onYouTubeIframeAPIReady = priorReady;
      window.clearTimeout(readyTimeout);
    };
    onReady = () => {
      restoreCallback();
      try { priorReady?.(); } catch { /* Keep this player independent of other page callbacks. */ }
      if (window.YT?.Player) resolve(window.YT);
      else reject(new YouTubeApiUnavailableError('The YouTube player API did not become available.'));
    };
    const onError = () => {
      restoreCallback();
      reject(new YouTubeApiUnavailableError('The YouTube player API could not be loaded.'));
    };

    window.onYouTubeIframeAPIReady = onReady;
    script.addEventListener('error', onError, { once: true });
    readyTimeout = window.setTimeout(onError, API_READY_TIMEOUT_MS);
    if (!script.isConnected) {
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.dataset.watchYoutubeApi = 'true';
      document.head.append(script);
    }
  }).catch((error: unknown) => {
    apiPromise = null;
    const script = document.querySelector<HTMLScriptElement>('script[data-watch-youtube-api]');
    if (script && !window.YT?.Player) script.remove();
    throw error;
  });

  return apiPromise;
}
