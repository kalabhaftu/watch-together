import { useState, type RefObject } from 'react';
import type { YouTubePlaybackPhase } from './useDesktopYouTubePlayback';
import type { DesktopYouTubeExternalDestination } from './desktop-youtube-external-links';

type DesktopYouTubePlaybackSurfaceProps = {
  phase: YouTubePlaybackPhase;
  error: string;
  autoplayBlocked: boolean;
  hostRef: RefObject<HTMLDivElement | null>;
  onLoad(): void;
  onStartPlayback(): void;
  onRetrySynchronization(): void;
  onUnload(): void;
  onOpenExternal(destination: DesktopYouTubeExternalDestination): Promise<void>;
};

export function DesktopYouTubePlaybackSurface({
  phase,
  error,
  autoplayBlocked,
  hostRef,
  onLoad,
  onStartPlayback,
  onRetrySynchronization,
  onUnload,
  onOpenExternal,
}: DesktopYouTubePlaybackSurfaceProps) {
  const [externalError, setExternalError] = useState('');
  const loading = phase === 'checking' || phase === 'loading';
  const playerReady = phase === 'ready';

  function openExternal(destination: DesktopYouTubeExternalDestination) {
    setExternalError('');
    void onOpenExternal(destination).catch(() => setExternalError('The default browser could not open that link.'));
  }

  return (
    <div className="desktop-youtube-surface" aria-busy={loading}>
      <div className="desktop-youtube-viewport" hidden={!loading && !playerReady} ref={hostRef} />
      {!playerReady ? (
        <div className="desktop-youtube-notice" role={phase === 'blocked' || phase === 'error' ? 'alert' : 'group'} aria-label="YouTube playback information">
          <strong>{phase === 'blocked' ? 'This video cannot play in the room' : 'Load the official YouTube player'}</strong>
          {error ? <p>{error}</p> : (
            <>
              <p><strong>Watch Privacy Summary:</strong> Before loading, Watch sends the video ID to YouTube’s Data API for an embed eligibility check; it does not save the result or expose its server credential to this app. Loading the player connects this device to YouTube, which may receive your IP address, app/browser details, and player activity.</p>
              <p><strong>Watch Media Terms Summary:</strong> Watch does not host or supply YouTube videos. Share only links you have permission to use. YouTube controls availability and player features; do not use Watch to download, extract, or bypass media restrictions.</p>
              <p>Loading the player is optional. Read the <button className="text-button" type="button" onClick={() => openExternal('youtube-terms')}>YouTube Terms</button> and <button className="text-button" type="button" onClick={() => openExternal('google-privacy')}>Google Privacy Policy</button>.</p>
            </>
          )}
          {loading ? <p role="status">{phase === 'checking' ? 'Checking YouTube embed eligibility…' : 'Loading YouTube’s player…'}</p> : null}
          {phase === 'idle' || phase === 'error' || phase === 'blocked' ? (
            <div className="desktop-youtube-actions">
              {phase !== 'blocked' ? <button className="secondary-button" type="button" onClick={onLoad}>Load YouTube player</button> : null}
              <button className="text-button" type="button" onClick={() => openExternal('video')}>Open on YouTube</button>
            </div>
          ) : null}
          {externalError ? <p role="alert">{externalError}</p> : null}
        </div>
      ) : null}
      {playerReady && autoplayBlocked ? (
        <p className="desktop-youtube-recovery" role="status">The WebView blocked synchronized playback. <button className="text-button" type="button" onClick={onStartPlayback}>Start playback</button></p>
      ) : null}
      {playerReady && error ? (
        <p className="desktop-youtube-recovery" role="alert">{error} <button className="text-button" type="button" onClick={onRetrySynchronization}>Retry room sync</button></p>
      ) : null}
      {playerReady ? <button className="text-button desktop-youtube-unload" type="button" onClick={onUnload}>Unload YouTube player</button> : null}
    </div>
  );
}
