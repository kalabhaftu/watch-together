'use client';

import Link from 'next/link';
import { MediaShelf, type SourceTab } from './media-shelf';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { PlaybackPlayerView } from './playback-player-view';
import { PlaybackQueuePanel } from './playback-queue-panel';
import { useDevicePlayback } from './use-device-playback';
import { LocalFileSourcePicker } from './local-file-source-picker';
import { useLocalFilePlayback } from './use-local-file-playback';
import type { PlaybackSnapshot, PlaybackSource } from '../../playback-contracts';
import { playbackSourceKey } from '../../../../../../packages/contracts/room-playback';
import { useWatchHistoryRecording } from '../../watch-history/use-watch-history-recording';
import { useYouTubeWatchHistoryRecording } from '../../watch-history/use-youtube-watch-history-recording';
import { useRoomPlaybackController } from './use-room-playback-controller';
import { addLocalFileToRoomQueue } from '../room-queue-client';
import { SharedMediaQueuePicker } from './shared-media-queue-picker';
import { PlaybackStreamControls } from './playback-stream-controls';
import { useRoomPlaybackStream } from './use-room-playback-stream';
import {
  youtubeVideoIdFromUrl,
  youtubeWatchUrlFromVideoId,
} from '../../../../../../packages/contracts/youtube-playback';
import { useYouTubePlayback } from './use-youtube-playback';
import { useBrowserNetworkEstimate } from '../../media-playback/use-browser-network-estimate';
import {
  roomScreenShareQualityProfile,
  type RoomScreenShareQualityMode,
} from './communication/room-screen-share-quality-policy';

export function PlaybackPanel({
  roomId,
  role,
  ownerId,
  pictureInPictureActive,
  onOpenCallMedia,
  workspaceRef,
  fullscreenToggleRef,
  onFullscreenModeChange,
}: {
  roomId: string;
  role: string;
  ownerId: string;
  pictureInPictureActive: boolean;
  onOpenCallMedia(): void;
  workspaceRef?: RefObject<HTMLElement | null>;
  fullscreenToggleRef?: RefObject<(() => void) | null>;
  onFullscreenModeChange?(active: boolean): void;
}) {
  const autoLoadedYouTubeKeyRef = useRef<string | null>(null);
  const [active, setActive] = useState<SourceTab | null>(null);
  const [streamQualityMode, setStreamQualityMode] = useState<RoomScreenShareQualityMode>('automatic');
  const streamNetworkEstimate = useBrowserNetworkEstimate();
  const streamProfile = roomScreenShareQualityProfile(streamQualityMode, streamNetworkEstimate);
  const room = useRoomPlaybackController({ roomId, role });
  const localFile = useLocalFilePlayback(room.playback, roomId);
  useEffect(() => {
    if (room.loadState === 'no-access' || room.loadState === 'signed-out') localFile.clear();
  }, [localFile.clear, room.loadState]);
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
      void loadQueueMedia();
    },
  });
  const loadYouTube = youtubePlayback.load;
  const youtubeAutoLoadKey = youtubeVideoId && currentSourceKey
    ? `${currentSourceKey}:${room.playback?.currentQueueItemId ?? ''}`
    : null;
  useEffect(() => {
    if (!youtubeAutoLoadKey) {
      autoLoadedYouTubeKeyRef.current = null;
      return;
    }
    if (
      youtubePlayback.phase !== 'idle' ||
      youtubePlayback.loadedVideoId === youtubeVideoId ||
      autoLoadedYouTubeKeyRef.current === youtubeAutoLoadKey
    ) return;
    autoLoadedYouTubeKeyRef.current = youtubeAutoLoadKey;
    void loadYouTube();
  }, [loadYouTube, youtubeAutoLoadKey, youtubePlayback.loadedVideoId, youtubePlayback.phase, youtubeVideoId]);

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
    streamProfile,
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

  async function playChosenMedia(loaded: PlaybackSnapshot) {
    if (room.getPlaybackSnapshot()?.revision !== loaded.revision) return;
    if (loaded.source.kind === 'local-file') {
      const selection = localFile.selection;
      const matches = selection?.source.kind === 'local-file' &&
        selection.source.fingerprint.digestHex === loaded.source.fingerprint.digestHex;
      if (!matches) {
        setActive('file');
        return;
      }
      setActive(null);
      if (!loaded.isPlaying) await room.runCommand({ command: 'play' });
      return;
    }
    const videoId = youtubeVideoIdFromUrl(loaded.source.url);
    if (!videoId) device.loadSourceOnThisDevice(loaded.source.url);
    setActive(null);
    if (!loaded.isPlaying) await room.runCommand({ command: 'play' });
  }

  async function loadQueueMedia(id?: string) {
    const loaded = await room.nextItem(id);
    if (!loaded) return;
    if (id) await playChosenMedia(loaded);
    else setActive(null);
  }

  async function playLink() {
    const loaded = await room.loadLink();
    if (loaded) await playChosenMedia(loaded);
  }

  async function queueLocalFile(source: Extract<PlaybackSource, { kind: 'local-file' }>, title: string) {
    try {
      const item = await addLocalFileToRoomQueue(roomId, source, title);
      await room.refresh();
      room.setSelectedItemId(item.id);
      setActive('queue');
    } catch (error) {
      room.setMessage(error instanceof Error ? error.message : 'Could not add this local file to the queue.');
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
      <PlaybackPlayerView
        onAddMedia={() => setActive('link')}
        roomId={roomId}
        ownerId={ownerId}
        pictureInPictureActive={pictureInPictureActive}
        onOpenCallMedia={onOpenCallMedia}
        title={room.playback?.title || 'Player'}
        connection={room.connection}
        connectionLabel={connectionLabel}
        playback={room.playback}
        isOwner={room.isOwner}
        busy={room.busy}
        mediaUrl={mediaUrl}
        localSourceLoaded={
          device.localSourceLoaded && device.localSourceKey === currentSourceKey && device.localSourceUrl === mediaUrl
        }
        youtubeVideoId={youtubeVideoId}
        showYouTubeLoadAction={youtubeAutoLoadKey !== null && autoLoadedYouTubeKeyRef.current === youtubeAutoLoadKey}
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
        onTogglePlayback={() => {
          const shouldPlay = !room.playback?.isPlaying;
          if (youtubeVideoId) youtubePlayback.togglePlayback();
          else if (shouldPlay) void device.startLocalPlayback();
          else device.videoRef.current?.pause();
          void room.runCommand({ command: shouldPlay ? 'play' : 'pause' });
        }}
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
        streamPhase={playbackStream.phase}
        hostVideoTrack={playbackStream.remoteVideoTrack}
        hostAudioTrack={playbackStream.remoteAudioTrack}
        workspaceRef={workspaceRef}
        fullscreenToggleRef={fullscreenToggleRef}
        onFullscreenModeChange={onFullscreenModeChange}
      />

      <MediaShelf
        owner={room.isOwner}
        count={room.queue.items.length}
        message={room.message}
        active={active}
        onChange={setActive}
        queue={
          <PlaybackQueuePanel
            roomId={roomId}
            isOwner={room.isOwner}
            busy={room.busy}
            queue={room.queue}
            view={active === 'link' ? 'link' : 'queue'}
            currentQueueItemId={room.playback?.currentQueueItemId ?? null}
            sourceUrlInput={room.sourceUrlInput}
            titleInput={room.titleInput}
            onSourceUrlChange={room.setSourceUrlInput}
            onTitleChange={room.setTitleInput}
            onPlayLink={() => void playLink()}
            onAddQueueItem={async () => {
              if (await room.addQueueItem()) setActive('queue');
            }}
            onLoadItem={(id) => void loadQueueMedia(id)}
            onNextItem={() => void room.nextItem()}
            onChangeQueueItem={(itemId, action, direction) => void room.changeQueueItem(itemId, action, direction)}
          />
        }
        library={
          <SharedMediaQueuePicker
            roomId={roomId}
            active={active === 'library'}
            isOwner={room.isOwner}
            busy={room.busy}
            onAdded={(item, action) => {
              if (action === 'play') {
                setActive(null);
                void loadQueueMedia(item.id);
                return;
              }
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
              onShare={(source, title) => {
                setActive(null);
                void room.runCommand({ command: 'load', source, title });
              }}
              onQueue={queueLocalFile}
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
              streamQualityMode={streamQualityMode}
              streamProfile={streamProfile}
              remoteMaxHeight={playbackStream.remoteMaxHeight}
              remoteQuality={playbackStream.remoteQuality}
              onStreamQualityModeChange={setStreamQualityMode}
              onRemoteQualityChange={playbackStream.setRemoteQuality}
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
      {room.message && !active ? (
        <p className="form-message" role="status" aria-live="polite">
          {room.message}
        </p>
      ) : null}
    </section>
  );
}
