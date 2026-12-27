'use client';

import { Film01Icon, PlayIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState, type RefObject } from 'react';
import type { YouTubePlaybackPhase } from './use-youtube-playback';
import { YouTubeLocalPlayback } from './youtube-local-playback';
import { youtubeThumbnailUrl } from '../youtube-thumbnail';

type YouTubePlaybackSurfaceProps = {
  videoId: string;
  title?: string;
  phase: YouTubePlaybackPhase;
  error: string;
  apiUnavailable: boolean;
  autoplayBlocked: boolean;
  showIdleAction?: boolean;
  hostRef: RefObject<HTMLDivElement | null>;
  onLoad(): void;
  onStartPlayback(): void;
  onRetrySynchronization(): void;
  onReloadPlayer(): void;
};

const YOUTUBE_TERMS_URL = 'https://www.youtube.com/t/terms';
const GOOGLE_PRIVACY_URL = 'https://policies.google.com/privacy';

function openOnYouTube(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function YouTubePlaybackSurface({
  videoId,
  title,
  phase,
  error,
  apiUnavailable,
  autoplayBlocked,
  showIdleAction = true,
  hostRef,
  onLoad,
  onStartPlayback,
  onRetrySynchronization,
  onReloadPlayer,
}: YouTubePlaybackSurfaceProps) {
  const [localVideoId, setLocalVideoId] = useState<string | null>(null);
  const [failedThumbnailId, setFailedThumbnailId] = useState<string | null>(null);
  const localPlayback = phase === 'error' && apiUnavailable && localVideoId === videoId;
  const loading = phase === 'checking' || phase === 'loading';
  const playerReady = phase === 'ready';
  // Keep the iframe's container laid out while the provider initializes it;
  // mounting into a hidden (display:none) host can leave YouTube's player blank.
  const mountVisible = phase === 'loading' || playerReady;
  const showNotice = !localPlayback && !playerReady && (phase !== 'idle' || showIdleAction);

  return (
    <div className="youtube-playback-surface" aria-busy={loading}>
      <div className="youtube-player-viewport" hidden={!mountVisible} ref={hostRef} />
      {localPlayback ? <YouTubeLocalPlayback videoId={videoId} onClose={() => setLocalVideoId(null)} /> : null}
      {showNotice ? (
        <div
          className="youtube-player-notice"
          role={phase === 'blocked' || phase === 'error' ? 'alert' : 'group'}
          aria-label="YouTube playback notice"
        >
          {phase !== 'blocked' && failedThumbnailId !== videoId ? (
            <img className="youtube-player-poster" src={youtubeThumbnailUrl(videoId)} alt=""
              onError={() => setFailedThumbnailId(videoId)} />
          ) : (
            <span className="video-empty-mark youtube-player-notice-mark" aria-hidden="true">
              <HugeiconsIcon icon={Film01Icon} size={22} />
            </span>
          )}
          <strong>{phase === 'blocked' ? 'This video cannot play in the room' : title || 'YouTube video'}</strong>
          {error ? <p>{error}</p> : null}
          {loading ? (
            <p role="status">
              {phase === 'checking' ? 'Checking YouTube embed eligibility…' : 'Loading YouTube’s player…'}
            </p>
          ) : null}
          {(phase === 'idle' && showIdleAction) || phase === 'error' || phase === 'blocked' ? (
            <div className="youtube-player-actions">
              {phase !== 'blocked' ? (
                <button className="button-primary" type="button" onClick={() => { setLocalVideoId(null); onLoad(); }}>
                  <HugeiconsIcon icon={PlayIcon} size={18} aria-hidden />
                  {phase === 'error' ? 'Try again' : 'Watch in room'}
                </button>
              ) : null}
              {phase === 'error' && apiUnavailable ? (
                <button className="text-button" type="button" onClick={() => setLocalVideoId(videoId)}>
                  Play on this device only
                </button>
              ) : null}
              <a href={openOnYouTube(videoId)} target="_blank" rel="noopener noreferrer">
                Open on YouTube
              </a>
            </div>
          ) : null}
          {phase === 'idle' && showIdleAction ? (
            <details className="youtube-player-privacy">
              <summary>Privacy</summary>
              <p>
                Loading the embedded player connects your browser to YouTube. Read Watch’s <a href="/terms">Terms</a>{' '}
                and <a href="/privacy">Privacy Policy</a>, <a href={YOUTUBE_TERMS_URL} target="_blank" rel="noopener noreferrer">YouTube Terms</a>,
                {' '}and <a href={GOOGLE_PRIVACY_URL} target="_blank" rel="noopener noreferrer">Google Privacy Policy</a>.
              </p>
            </details>
          ) : null}
        </div>
      ) : null}
      {playerReady && autoplayBlocked ? (
        <p className="youtube-player-recovery" role="status">
          <span>Your browser has not started synchronized playback.</span>
          <button className="text-button" type="button" onClick={onStartPlayback}>
            Start playback
          </button>
          <button className="text-button" type="button" onClick={onReloadPlayer}>
            Reload player
          </button>
        </p>
      ) : null}
      {playerReady && error ? (
        <p className="youtube-player-recovery" role="alert">
          <span>{error}</span>
          <button className="text-button" type="button" onClick={onRetrySynchronization}>
            Retry room sync
          </button>
          <button className="text-button" type="button" onClick={onReloadPlayer}>
            Reload player
          </button>
        </p>
      ) : null}
    </div>
  );
}
