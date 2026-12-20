'use client';

import Link from 'next/link';
import { MediaShelf, type SourceTab } from './media-shelf';
import { useRef, useState } from 'react';
import { PlaybackPlayerView } from './playback-player-view';
import { PlaybackQueuePanel } from './playback-queue-panel';
import { useDevicePlayback } from './use-device-playback';
import { LocalFileSourcePicker } from './local-file-source-picker';
import { useLocalFilePlayback } from './use-local-file-playback';
import { playbackSourceKey } from '../../../../../../packages/contracts/room-playback';
import { useWatchHistoryRecording } from '../../watch-history/use-watch-history-recording';
import { useYouTubeWatchHistoryRecording } from '../../watch-history/use-youtube-watch-history-recording';
import { useRoomPlaybackController } from './use-room-playback-controller';
import { SharedMediaQueuePicker } from './shared-media-queue-picker';
import { PlaybackStreamControls } from './playback-stream-controls';
import { useRoomPlaybackStream } from './use-room-playback-stream';
import {
  youtubeVideoIdFromUrl,
  youtubeWatchUrlFromVideoId,
} from '../../../../../../packages/contracts/youtube-playback';
import { useYouTubePlayback } from './use-youtube-playback';

export function PlaybackPanel({ roomId, role }: { roomId: string; role: string }) {
  const playerHeading = useRef<HTMLHeadingElement>(null);
  const [active, setActive] = useState<SourceTab | null>(null);
  const room = useRoomPlaybackController({ roomId, role });
  const localFile = useLocalFilePlayback(room.playback);
  const [usingHostPlayback, setUsingHostPlayback] = useState(false);
  const currentSourceKey = room.playback ? playbackSourceKey(room.playback.source) : null;
  const localMediaUrl = room.playback?.source.kind === 'url' ? room.playback.source.url : localFile.objectUrl;
  const mediaUrl = usingHostPlayback ? null : localMediaUrl;
  const device = useDevicePlayback({
    playback: room.playback,
    mediaUrl,
    getPlaybackSnapshot: room.getPlaybackSnapshot,
    getServerOffsetMs: room.getServerOffsetMs,
  });
  const youtubeVideoId = room.playback?.source.kind === 'url' ? youtubeVideoIdFromUrl(room.playback.source.url) : null;
  const youtubePlayback = useYouTubePlayback({
    roomId,
    videoId: youtubeVideoId,
    playback: room.playback,
    getPlaybackSnapshot: room.getPlaybackSnapshot,
    getServerOffsetMs: room.getServerOffsetMs,
    isOwner: room.isOwner,
    onOwnerCommand: (command) => {
      void room.runCommand(command);
    },
    onOwnerEnded: () => {
      void room.nextItem();
    },
  });
  const sourceFingerprint =
    room.loadState === 'ready' && room.playback?.source.kind === 'local-file'
      ? room.playback.source.fingerprint.digestHex
      : null;
  const streamSessionId = room.playback?.source.kind === 'local-file' ? room.playback.streamSessionId : null;
  const playbackStream = useRoomPlaybackStream({
    roomId,
    sourceFingerprint,
    streamSessionId,
    isOwner: room.isOwner,
    localSourceLoaded: device.localSourceLoaded && !usingHostPlayback,
    videoRef: device.videoRef,
    setUsingHostPlayback,
  });
  useWatchHistoryRecording({
    videoRef: device.videoRef,
    sourceUrl: room.playback?.source.kind === 'url' && !youtubeVideoId ? room.playback.source.url : null,
    title: room.playback?.title ?? null,
    isLoaded:
      room.playback?.source.kind === 'url' &&
      !youtubeVideoId &&
      device.localSourceLoaded &&
      device.localSourceUrl === room.playback.source.url,
  });
  useYouTubeWatchHistoryRecording({
    sourceUrl: youtubeWatchUrlFromVideoId(youtubeVideoId),
    title: room.playback?.title ?? null,
    enabled: Boolean(
      youtubeVideoId && youtubePlayback.phase === 'ready' && youtubePlayback.loadedVideoId === youtubeVideoId,
    ),
    synchronized: youtubePlayback.isSynchronized,
    flushSequence: youtubePlayback.progressFlushSequence,
    currentTimeSeconds: youtubePlayback.currentTime,
    durationSeconds: youtubePlayback.duration,
    isPlaying: youtubePlayback.isPlaying,
  });

  async function loadItem(id: string) {
    const selected = room.queue?.items.find((item) => item.id === id);
    if (!selected) {
      room.setMessage('Choose a queue item to load.');
      return;
    }
    room.setSelectedItemId(id);
    const source = { kind: 'url' as const, url: selected.sourceUrl };
    const sourceKey = playbackSourceKey(source);
    device.allowSource(sourceKey);
    const loaded = await room.runCommand({ command: 'load', source, title: selected.title });
    if (loaded) {
      device.markSourceLoaded(sourceKey);
      setActive(null);
      playerHeading.current?.focus();
    } else {
      device.revokeSourcePermission();
    }
  }

  async function seekTo(value: number) {
    if (youtubeVideoId) youtubePlayback.seek(value);
    else device.setCurrentPosition(value);
    await room.runCommand({ command: 'seek', positionMs: Math.round(value * 1_000) });
  }

  const connectionLabel =
    room.connection === 'connected'
      ? 'Live sync connected'
      : room.connection === 'reconnecting'
        ? 'Reconnecting sync'
        : room.connection === 'paused'
          ? 'Sync paused while hidden'
          : room.connection === 'fallback'
            ? 'Periodic sync only'
            : 'Connecting sync';

  if (room.loadState === 'loading') {
    return (
      <section className="playback-panel">
        <p className="auth-status" role="status" aria-live="polite">
          Connecting to room playback…
        </p>
      </section>
    );
  }
  if (room.loadState === 'signed-out') {
    return (
      <section className="playback-panel" aria-labelledby="playback-title">
        <div className="playback-section-heading">
          <h3 id="playback-title">Playback</h3>
        </div>
        <p className="form-message" role="alert">
          Sign in to view room playback.
        </p>
        <Link
          className="button-primary auth-action-link"
          href={`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`}
        >
          Sign in
        </Link>
      </section>
    );
  }
  if (room.loadState === 'no-access') {
    return (
      <section className="playback-panel" aria-labelledby="playback-title">
        <div className="playback-section-heading">
          <h3 id="playback-title">Playback</h3>
        </div>
        <p className="form-message" role="status">
          Your access to this room has ended.
        </p>
        <Link className="button-secondary auth-action-link" href="/rooms">
          Back to rooms
        </Link>
      </section>
    );
  }
  if (room.loadState === 'unavailable' || !room.queue) {
    return (
      <section className="playback-panel" aria-labelledby="playback-title">
        <div className="playback-section-heading">
          <h3 id="playback-title">Playback</h3>
          <span className="sync-state">Unavailable</span>
        </div>
        <p className="form-message" role="status">
          {room.message || 'Playback service is unavailable.'}
        </p>
        <button className="button-secondary" type="button" onClick={room.retry}>
          Try again
        </button>
      </section>
    );
  }

  return (
    <section className="playback-panel" aria-labelledby="playback-title">
      <div className="playback-section-heading">
        <div>
          <h3 id="playback-title" tabIndex={-1} ref={playerHeading}>
            {room.playback?.title || 'Player'}
          </h3>
        </div>
        <span className={`sync-state sync-${room.connection}`} role="status" aria-live="polite">
          <span className="badge-dot" aria-hidden="true" />
          {connectionLabel}
        </span>
      </div>

      <PlaybackPlayerView
        onAddMedia={() => setActive('queue')}
        roomId={roomId}
        playback={room.playback}
        isOwner={room.isOwner}
        busy={room.busy}
        mediaUrl={mediaUrl}
        localSourceLoaded={
          device.localSourceLoaded && device.localSourceKey === currentSourceKey && device.localSourceUrl === mediaUrl
        }
        youtubeVideoId={youtubeVideoId}
        youtubePlayback={youtubePlayback}
        localMessage={device.localMessage}
        videoRef={device.videoRef}
        currentTime={youtubeVideoId ? youtubePlayback.currentTime : device.currentTime}
        duration={youtubeVideoId ? youtubePlayback.duration : device.duration}
        rateInput={room.rateInput}
        onLoadedMetadata={device.onLoadedMetadata}
        onTimeUpdate={device.onTimeUpdate}
        onVideoError={device.onVideoError}
        onLoadOnThisDevice={device.loadOnThisDevice}
        onPlayOnThisDevice={() => void device.startLocalPlayback()}
        onUnloadOnThisDevice={device.unloadOnThisDevice}
        onTogglePlayback={() => void room.runCommand({ command: room.playback?.isPlaying ? 'pause' : 'play' })}
        onSeekChange={youtubeVideoId ? youtubePlayback.previewSeek : device.setCurrentPosition}
        onSeekCommit={(time) => void seekTo(time)}
        onSeekKeyUp={(time, key) => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) void seekTo(time);
        }}
        onRateChange={(value) => {
          const playbackRate = Number(value);
          room.setRateInput(value);
          void room.runCommand({ command: 'rate', playbackRate });
        }}
        onLoopChange={(loop) => void room.runCommand({ command: 'loop', loop })}
        usingHostPlayback={usingHostPlayback}
        hostVideoTrack={playbackStream.remoteVideoTrack}
        hostAudioTrack={playbackStream.remoteAudioTrack}
      />

      <MediaShelf
        owner={room.isOwner}
        count={room.queue.items.length}
        active={active}
        onChange={setActive}
        queue={
          <PlaybackQueuePanel
            roomId={roomId}
            isOwner={room.isOwner}
            busy={room.busy}
            queue={room.queue}
            currentQueueItemId={room.playback?.currentQueueItemId ?? null}
            sourceUrlInput={room.sourceUrlInput}
            titleInput={room.titleInput}
            onSourceUrlChange={room.setSourceUrlInput}
            onTitleChange={room.setTitleInput}
            onAddQueueItem={(event) => void room.addQueueItem(event)}
            onLoadItem={(id) => void loadItem(id)}
            onNextItem={() => void room.nextItem()}
            onChangeQueueItem={(itemId, action, direction) => void room.changeQueueItem(itemId, action, direction)}
          />
        }
        library={
          <SharedMediaQueuePicker
            roomId={roomId}
            isOwner={room.isOwner}
            busy={room.busy}
            onAdded={(item) => {
              room.setSelectedItemId(item.id);
              setActive('queue');
              void room.refresh();
            }}
          />
        }
        file={
          <>
            <LocalFileSourcePicker
              isOwner={room.isOwner}
              busy={room.busy}
              currentSource={room.playback?.source ?? null}
              selectedSource={localFile.selection?.source ?? null}
              fileName={localFile.fileName}
              fingerprinting={localFile.fingerprinting}
              error={localFile.error}
              isMatchingFile={localFile.isMatchingFile}
              onFileSelected={(file) => void localFile.selectFile(file)}
              onClear={localFile.clear}
              onShare={(source, title) => void room.runCommand({ command: 'load', source, title })}
            />
            <PlaybackStreamControls
              isLocalFile={room.playback?.source.kind === 'local-file'}
              streamAvailable={Boolean(streamSessionId)}
              isOwner={room.isOwner}
              canPublish={playbackStream.canPublish}
              captureSupported={playbackStream.canCapture}
              phase={playbackStream.phase}
              hasHostVideo={Boolean(playbackStream.remoteVideoTrack)}
              usingHostPlayback={usingHostPlayback}
              outgoingMaxBitrate={playbackStream.outgoingProfile.maxBitrate}
              outgoingMaxFrameRate={playbackStream.outgoingProfile.maxFrameRate}
              error={playbackStream.error}
              onStart={() => void playbackStream.startHostStream()}
              onConnect={() => void playbackStream.connectAsSubscriber()}
              onStop={() => void playbackStream.stop()}
              onUseHostPlayback={() => playbackStream.setUsingHostPlayback(true)}
              onUseLocalPlayback={() => playbackStream.setUsingHostPlayback(false)}
            />
          </>
        }
      />
      {room.message ? (
        <p className="form-message" role="status" aria-live="polite">
          {room.message}
        </p>
      ) : null}
    </section>
  );
}
