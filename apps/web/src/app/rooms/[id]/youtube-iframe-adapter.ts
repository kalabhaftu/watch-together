import { loadYouTubeIframeApi, type YouTubePlayer } from './youtube-iframe-api';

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

export async function mountYouTubeIframePlayer(
  host: HTMLElement,
  videoId: string,
  loop: boolean,
  signal: AbortSignal,
  callbacks: YouTubePlayerCallbacks,
): Promise<YouTubePlayerHandle> {
  const api = await loadYouTubeIframeApi();
  if (signal.aborted || !host.isConnected) throw new DOMException('The player was closed.', 'AbortError');

  const iframe = document.createElement('iframe');
  iframe.title = 'YouTube video player';
  iframe.allow = 'autoplay; encrypted-media; picture-in-picture; web-share';
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  iframe.className = 'youtube-player-iframe';
  const embedUrl = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
  embedUrl.searchParams.set('autoplay', '0');
  embedUrl.searchParams.set('controls', '1');
  embedUrl.searchParams.set('enablejsapi', '1');
  embedUrl.searchParams.set('loop', loop ? '1' : '0');
  embedUrl.searchParams.set('origin', window.location.origin);
  embedUrl.searchParams.set('playlist', videoId);
  embedUrl.searchParams.set('playsinline', '1');
  iframe.src = embedUrl.toString();
  host.replaceChildren(iframe);

  return new Promise<YouTubePlayerHandle>((resolve, reject) => {
    let player: YouTubePlayer | null = null;
    let ready = false;
    let destroyed = false;
    const destroy = () => {
      if (destroyed) return;
      destroyed = true;
      try { player?.destroy(); } catch { /* The iframe may already be gone. */ }
      iframe.remove();
    };
    const onAbort = () => {
      destroy();
      if (!ready) reject(new DOMException('The player was closed.', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });

    try {
      player = new api.Player(iframe, {
        events: {
          onReady: (event) => {
            if (signal.aborted) return;
            ready = true;
            signal.removeEventListener('abort', onAbort);
            callbacks.onReady(event.target);
            resolve({ player: event.target, iframe, destroy });
          },
          onStateChange: (event) => callbacks.onStateChange(event.target, event.data),
          onPlaybackRateChange: (event) => callbacks.onPlaybackRateChange(event.target, event.data),
          onAutoplayBlocked: () => callbacks.onAutoplayBlocked(),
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
