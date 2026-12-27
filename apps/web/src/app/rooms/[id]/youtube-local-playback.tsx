'use client';

// The provider's ordinary embed remains available when its JavaScript API fails.
// Without that API, playback cannot be controlled or synchronized by the room.
export function YouTubeLocalPlayback({ videoId, onClose }: { videoId: string; onClose(): void }) {
  const embed = new URL(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`);
  embed.searchParams.set('autoplay', '1');
  embed.searchParams.set('playsinline', '1');
  embed.searchParams.set('controls', '1');

  return (
    <div className="youtube-local-playback">
      <div className="youtube-player-viewport">
        <iframe
          className="youtube-player-iframe"
          src={embed.toString()}
          title="YouTube local video player"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
      <div className="youtube-local-playback-notice">
        <span role="status">Device-only player. Room synchronization is unavailable.</span>
        <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`} target="_blank" rel="noopener noreferrer">
          Open on YouTube
        </a>
        <button className="text-button" type="button" onClick={onClose}>Close local playback</button>
      </div>
    </div>
  );
}
