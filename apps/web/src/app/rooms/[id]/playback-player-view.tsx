'use client';

import type { RefObject } from 'react';
import type { PlaybackSnapshot } from '../../rooms-client';

type PlaybackPlayerViewProps = {
  roomId: string;
  playback: PlaybackSnapshot | null;
  isOwner: boolean;
  busy: boolean;
  localSourceLoaded: boolean;
  localMessage: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  currentTime: number;
  duration: number;
  rateInput: string;
  onLoadedMetadata(): void;
  onTimeUpdate(): void;
  onVideoError(): void;
  onLoadOnThisDevice(): void;
  onPlayOnThisDevice(): void;
  onUnloadOnThisDevice(): void;
  onTogglePlayback(): void;
  onSeekChange(time: number): void;
  onSeekCommit(time: number): void;
  onSeekKeyUp(time: number, key: string): void;
  onRateChange(value: string): void;
  onLoopChange(loop: boolean): void;
};

export function PlaybackPlayerView({
  roomId,
  playback,
  isOwner,
  busy,
  localSourceLoaded,
  localMessage,
  videoRef,
  currentTime,
  duration,
  rateInput,
  onLoadedMetadata,
  onTimeUpdate,
  onVideoError,
  onLoadOnThisDevice,
  onPlayOnThisDevice,
  onUnloadOnThisDevice,
  onTogglePlayback,
  onSeekChange,
  onSeekCommit,
  onSeekKeyUp,
  onRateChange,
  onLoopChange,
}: PlaybackPlayerViewProps) {
  const progressMax = duration > 0 ? duration : Math.max(60, currentTime + 30);
  const playbackActive = Boolean(playback?.sourceUrl);

  return (
    <>
      <div className="video-frame">
        {playback?.sourceUrl && localSourceLoaded ? (
          <video
            ref={videoRef}
            src={playback.sourceUrl}
            playsInline
            preload="metadata"
            loop={playback.loop}
            onLoadedMetadata={onLoadedMetadata}
            onDurationChange={onLoadedMetadata}
            onTimeUpdate={onTimeUpdate}
            onError={onVideoError}
            aria-label={playback.title || 'Room media'}
          />
        ) : (
          <div className="video-empty">
            <span className="video-empty-mark" aria-hidden="true">▶</span>
            <strong>{playback?.title || 'No media loaded'}</strong>
            <span>{playback?.sourceUrl ? 'The shared URL stays unloaded until you choose to play it on this device.' : isOwner ? 'Add a direct media URL to the queue, then load it.' : 'The room owner can load an item from the queue.'}</span>
            {playback?.sourceUrl ? <button className="button-secondary" type="button" onClick={onLoadOnThisDevice}>Load media on this device</button> : null}
          </div>
        )}
      </div>

      <div className="playback-now-playing">
        <div>
          <span className="field-hint">Now playing</span>
          <strong>{playback?.title || 'Nothing selected'}</strong>
        </div>
        <span className="playback-revision">Revision {playback?.revision ?? 0}</span>
      </div>

      {localMessage ? (
        <div className="local-playback-message" role="status">
          <span>{localMessage}</span>
          {playback?.isPlaying ? <button className="text-button" type="button" onClick={onPlayOnThisDevice}>Play on this device</button> : null}
        </div>
      ) : null}
      {localSourceLoaded ? <button className="text-button unload-media-button" type="button" onClick={onUnloadOnThisDevice}>Unload media on this device</button> : null}

      <div className="playback-controls">
        <button className="button-secondary" type="button" disabled={!isOwner || busy || !playbackActive} onClick={onTogglePlayback}>
          {playback?.isPlaying ? 'Pause' : 'Play'}
        </button>
        <label className="playback-seek-label" htmlFor={`seek-${roomId}`}>Position</label>
        <input
          id={`seek-${roomId}`}
          className="playback-seek"
          type="range"
          min="0"
          max={progressMax}
          step="0.25"
          value={Math.min(currentTime, progressMax)}
          disabled={!isOwner || busy || !playbackActive}
          onChange={(event) => onSeekChange(Number(event.currentTarget.value))}
          onPointerUp={(event) => onSeekCommit(Number(event.currentTarget.value))}
          onKeyUp={(event) => onSeekKeyUp(Number(event.currentTarget.value), event.key)}
        />
        <span className="playback-clock">{Math.floor(currentTime / 60)}:{String(Math.floor(currentTime % 60)).padStart(2, '0')} / {duration ? `${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, '0')}` : '—:—'}</span>
        <label className="playback-select-label" htmlFor={`rate-${roomId}`}>Speed</label>
        <select
          id={`rate-${roomId}`}
          value={rateInput}
          disabled={!isOwner || busy || !playbackActive}
          onChange={(event) => onRateChange(event.currentTarget.value)}
        >
          <option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1">1×</option>
          <option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option>
        </select>
        <label className="loop-control" htmlFor={`loop-${roomId}`}>
          <input
            id={`loop-${roomId}`}
            type="checkbox"
            checked={playback?.loop ?? false}
            disabled={!isOwner || busy || !playbackActive}
            onChange={(event) => onLoopChange(event.currentTarget.checked)}
          />
          Repeat
        </label>
      </div>
    </>
  );
}
