'use client';

import { PlayIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { RefObject } from 'react';
import type { YouTubePlaybackPhase } from './use-youtube-playback';

type YouTubePlaybackSurfaceProps = {
  videoId: string;
  phase: YouTubePlaybackPhase;
  error: string;
  autoplayBlocked: boolean;
  hostRef: RefObject<HTMLDivElement | null>;
  onLoad(): void;
  onStartPlayback(): void;
  onRetrySynchronization(): void;
  onUnload(): void;
};

const YOUTUBE_TERMS_URL = 'https://www.youtube.com/t/terms';
const GOOGLE_PRIVACY_URL = 'https://policies.google.com/privacy';

function openOnYouTube(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function YouTubePlaybackSurface({
  videoId,
  phase,
  error,
  autoplayBlocked,
  hostRef,
  onLoad,
  onStartPlayback,
  onRetrySynchronization,
  onUnload,
}: YouTubePlaybackSurfaceProps) {
  const loading = phase === 'checking' || phase === 'loading';
  const playerReady = phase === 'ready';
  const showNotice = !playerReady;

  return (
    <div className="youtube-playback-surface" aria-busy={loading}>
      <div className="youtube-player-viewport" hidden={!playerReady} ref={hostRef} />
      {showNotice ? (
        <div
          className="youtube-player-notice"
          role={phase === 'blocked' || phase === 'error' ? 'alert' : 'group'}
          aria-label="YouTube playback notice"
        >
          <strong>{phase === 'blocked' ? 'This video cannot play in the room' : 'Watch on YouTube'}</strong>
          {error ? (
            <p>{error}</p>
          ) : (
            <p>
              Playing loads YouTube’s player and shares player data with YouTube. See Watch’s <a href="/terms">Terms</a>{' '}
              and <a href="/privacy">Privacy Policy</a>, the{' '}
              <a href={YOUTUBE_TERMS_URL} target="_blank" rel="noopener noreferrer">
                YouTube Terms
              </a>
              , and{' '}
              <a href={GOOGLE_PRIVACY_URL} target="_blank" rel="noopener noreferrer">
                Google’s Privacy Policy
              </a>
              .
            </p>
          )}
          {loading ? (
            <p role="status">
              {phase === 'checking' ? 'Checking YouTube embed eligibility…' : 'Loading YouTube’s player…'}
            </p>
          ) : null}
          {phase === 'idle' || phase === 'error' || phase === 'blocked' ? (
            <div className="youtube-player-actions">
              {phase !== 'blocked' ? (
                <button className="button-primary" type="button" onClick={onLoad}>
                  <HugeiconsIcon icon={PlayIcon} size={18} aria-hidden />
                  {phase === 'error' ? 'Try again' : 'Watch here'}
                </button>
              ) : null}
              <a href={openOnYouTube(videoId)} target="_blank" rel="noopener noreferrer">
                Open on YouTube
              </a>
            </div>
          ) : null}
        </div>
      ) : null}
      {playerReady && autoplayBlocked ? (
        <p className="youtube-player-recovery" role="status">
          Your browser blocked synchronized playback.{' '}
          <button className="text-button" type="button" onClick={onStartPlayback}>
            Start playback
          </button>
        </p>
      ) : null}
      {playerReady && error ? (
        <p className="youtube-player-recovery" role="alert">
          {error}{' '}
          <button className="text-button" type="button" onClick={onRetrySynchronization}>
            Retry room sync
          </button>
        </p>
      ) : null}
      {playerReady ? (
        <button className="text-button youtube-player-unload" type="button" onClick={onUnload}>
          Unload YouTube player
        </button>
      ) : null}
    </div>
  );
}
