import { loadYouTubeIframeApi, type YouTubePlayer } from './iframe-api';

type YouTubePlayerCallbacks = {
  onReady(player: YouTubePlayer): void;
  onStateChange(player: YouTubePlayer, state: number): void;
  onPlaybackRateChange(player: YouTubePlayer, rate: number): void;
  onAutoplayBlocked(): void;
  onError(code: number): void;
};

export type YouTubePlayerHandle = {
  player: YouTubePlayer;
  iframe: HTMLIFrameElement;
  destroy(): void;
};

const PLAYER_READY_TIMEOUT_MS = 20_000;

export async function mountYouTubeIframePlayer(
  host: HTMLElement,
  videoId: string,
  loop: boolean,
  nativeControls: boolean,
  signal: AbortSignal,
  callbacks: YouTubePlayerCallbacks,
): Promise<YouTubePlayerHandle> {
  const api = await loadYouTubeIframeApi();
  if (signal.aborted || !host.isConnected) throw new DOMException('The player was closed.', 'AbortError');

  const iframe = document.createElement('iframe');
  iframe.title = 'YouTube video player';
  iframe.allow = 'autoplay; encrypted-media; picture-in-picture; web-share';
  iframe.allowFullscreen = false;
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  iframe.className = 'youtube-player-iframe';
  const embedUrl = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
  embedUrl.searchParams.set('autoplay', '0');
  // Watch's synchronized transport is always available. The account's controls
  // preference decides whether YouTube's own control bar is also shown for
  // native quality and caption selection; fullscreen stays on Watch's stage.
  embedUrl.searchParams.set('controls', nativeControls ? '1' : '0');
  embedUrl.searchParams.set('enablejsapi', '1');
  embedUrl.searchParams.set('loop', loop ? '1' : '0');
  embedUrl.searchParams.set('origin', window.location.origin);
  embedUrl.searchParams.set('fs', '0');
  embedUrl.searchParams.set('playlist', videoId);
  embedUrl.searchParams.set('playsinline', '1');
  iframe.src = embedUrl.toString();
  host.replaceChildren(iframe);

  return new Promise<YouTubePlayerHandle>((resolve, reject) => {
    let player: YouTubePlayer | null = null;
    let ready = false;
    let destroyed = false;
    let readyTimeout = 0;
    const destroy = () => {
      if (destroyed) return;
      destroyed = true;
      window.clearTimeout(readyTimeout);
      try { player?.destroy(); } catch { /* The iframe may already be gone. */ }
      iframe.remove();
    };
    const onAbort = () => {
      destroy();
      if (!ready) reject(new DOMException('The player was closed.', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    readyTimeout = window.setTimeout(() => {
      if (ready || destroyed) return;
      destroy();
      signal.removeEventListener('abort', onAbort);
      reject(new Error('YouTube did not finish loading the player. Try again or open the video on YouTube.'));
    }, PLAYER_READY_TIMEOUT_MS);

    try {
      player = new api.Player(iframe, {
        events: {
          onReady: (event) => {
            if (signal.aborted) return;
            ready = true;
            window.clearTimeout(readyTimeout);
            signal.removeEventListener('abort', onAbort);
            callbacks.onReady(event.target);
            resolve({ player: event.target, iframe, destroy });
          },
          onStateChange: (event) => {
            if (ready) callbacks.onStateChange(event.target, event.data);
          },
          onPlaybackRateChange: (event) => {
            if (ready) callbacks.onPlaybackRateChange(event.target, event.data);
          },
          onAutoplayBlocked: () => {
            if (ready) callbacks.onAutoplayBlocked();
          },
          onError: (event) => {
            callbacks.onError(event.data);
            if (!ready) {
              destroy();
              signal.removeEventListener('abort', onAbort);
              reject(new Error('YouTube could not embed this video.'));
            }
          },
        },
      });
      if (signal.aborted) onAbort();
    } catch (error) {
      destroy();
      signal.removeEventListener('abort', onAbort);
      reject(error);
    }
  });
}
