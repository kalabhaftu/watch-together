'use client';

import Link from 'next/link';
import { MediaShelf, type SourceTab } from './media-shelf';
import { VideoDirectory } from './video-directory-view';
import type { Directory } from './video-directory';
import { useEffect, useState, type RefObject } from 'react';
import { PlaybackPlayerView } from './playback-player-view';
import { YouTubePlayerBrowse } from './youtube-player-browse';
import { PlaybackStatusSurface } from './playback-status-surface';
import { PlaybackReconnectNotice } from './playback-reconnect-notice';
import { PlaybackQueuePanel } from './playback-queue-panel';
import { useDevicePlayback } from './use-device-playback';
import { LocalFileSourcePicker } from './local-file-source-picker';
import { useLocalFilePlayback } from './use-local-file-playback';
import { useRoomP2pPlayback } from './use-room-p2p-playback';
import { RoomP2pPlaybackControls } from './room-p2p-playback-controls';
import { useTorrentPlayback } from './use-torrent-playback';
import { RoomTorrentPlaybackControls } from './room-torrent-playback-controls';
import { shareRoomTorrentVideo } from './share-room-torrent-video';
import { RoomHlsPublishControls } from './room-hls-publish-controls';
import { LocalTranscodeAudioControl } from './local-transcode-audio-control';
import { readMagnetSource } from '../../../../../../packages/contracts/magnet-source';
import type { PlaybackSnapshot, PlaybackSource } from '../../playback-contracts';
import { playbackSourceKey } from '../../../../../../packages/contracts/room-playback';
import { useWatchHistoryRecording } from '../../watch-history/use-watch-history-recording';
import { useYouTubeWatchHistoryRecording } from '../../watch-history/use-youtube-watch-history-recording';
import { useRoomPlaybackController } from './use-room-playback-controller';
import { inferTitle, mediaUrl as validateMediaUrl } from './use-room-playback-owner-actions';
import { addLocalFileToRoomQueue } from '../room-queue-client';
import { SharedMediaQueuePicker } from './shared-media-queue-picker';
import { PlaybackStreamControls } from './playback-stream-controls';
import { useRoomPlaybackStream } from './use-room-playback-stream';
import {
  youtubeVideoIdFromUrl,
  youtubeWatchUrlFromVideoId,
} from '../../../../../../packages/contracts/youtube-playback';
import { useYouTubePlayback } from './use-youtube-playback';
import { RoomViewerPlayheadsPanel } from './room-viewer-playheads-panel';
import { useBrowserNetworkEstimate } from '../../media-playback/use-browser-network-estimate';
import {
  roomScreenShareQualityProfile,
  type RoomScreenShareQualityMode,
} from './communication/room-screen-share-quality-policy';

const YOUTUBE_UNLOADED_PREFIX = 'watch:room-youtube-unloaded:';

function youtubeUnloadedStorageKey(roomId: string, sourceKey: string): string {
  return `${YOUTUBE_UNLOADED_PREFIX}${roomId}:${sourceKey}`;
}

function isYouTubeSourceUnloaded(roomId: string, sourceKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(youtubeUnloadedStorageKey(roomId, sourceKey)) === '1';
  } catch {
    return false;
  }
}

function rememberYouTubeSourceUnloaded(roomId: string, sourceKey: string, unloaded: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const storageKey = youtubeUnloadedStorageKey(roomId, sourceKey);
    if (unloaded) window.sessionStorage.setItem(storageKey, '1');
    else window.sessionStorage.removeItem(storageKey);
  } catch {
    // Storage may be unavailable in private or restricted browsing contexts.
  }
}

export function PlaybackPanel({
  roomId,
  role,
  ownerId,
  pictureInPictureActive,
  onInvite,
  onOpenCallMedia,
  onOpenBrowser,
  onOpenActivity,
  onOpenService,
  workspaceRef,
  onToggleWorkspaceFullscreen,
  onFullscreenModeChange,
  onPlaybackAvailable,
}: {
  roomId: string;
  role: string;
  ownerId: string;
  pictureInPictureActive: boolean;
  onInvite?: () => void;
  onOpenCallMedia(): void;
  onOpenBrowser(): void;
  onOpenActivity(kind?: import('../../../../../../packages/contracts/room-activities').RoomActivityKind): void;
  onOpenService(service: import('./room-streaming-guide').RoomStreamingService): void;
  workspaceRef?: RefObject<HTMLElement | null>;
  onToggleWorkspaceFullscreen?(): void;
  onFullscreenModeChange?(active: boolean): void;
  onPlaybackAvailable?(available: boolean): void;
}) {
  const [youtubeUnloadedKey, setYoutubeUnloadedKey] = useState<string | null>(null);
  const [active, setActive] = useState<SourceTab | null>(null);
  const [queueAddMode, setQueueAddMode] = useState(false);
  const [youtubeBrowse, setYoutubeBrowse] = useState(false);
  const [youtubeInitialQuery, setYoutubeInitialQuery] = useState('');
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [directoryQueueMode, setDirectoryQueueMode] = useState(false);
  function changeMediaTab(tab: SourceTab | null) {
    if (tab === null || tab === 'queue') setQueueAddMode(false);
    if (tab) { setYoutubeBrowse(false); setDirectory(null); }
    setActive(tab);
  }
  const [streamQualityMode, setStreamQualityMode] = useState<RoomScreenShareQualityMode>('automatic');
  const streamNetworkEstimate = useBrowserNetworkEstimate();
  const streamProfile = roomScreenShareQualityProfile(streamQualityMode, streamNetworkEstimate);
  const room = useRoomPlaybackController({ roomId, role });
  const hasPlayback = room.loadState === 'ready' && room.playback !== null;
  useEffect(() => {
    onPlaybackAvailable?.(hasPlayback);
    return () => onPlaybackAvailable?.(false);
  }, [hasPlayback, onPlaybackAvailable]);
  const localFile = useLocalFilePlayback(room.playback, roomId);
  const magnetSource = room.loadState === 'ready' && room.playback?.source.kind === 'url'
    ? readMagnetSource(room.playback.source.url) : null;
  const torrent = useTorrentPlayback(magnetSource);
  const p2p = useRoomP2pPlayback({
    roomId, ownerId, isOwner: room.isOwner,
    fingerprint: room.loadState === 'ready' && room.playback?.source.kind === 'local-file'
      ? room.playback.source.fingerprint.digestHex : null,
    revision: room.playback?.source.kind === 'local-file' ? room.playback.revision : null,
    file: localFile.isMatchingFile ? localFile.selection?.file ?? null : null,
  });
  useEffect(() => {
    if (room.loadState === 'no-access' || room.loadState === 'signed-out') localFile.clear();
  }, [localFile.clear, room.loadState]);
  const [usingHostPlayback, setUsingHostPlayback] = useState(false);
  const currentSourceKey = room.playback ? playbackSourceKey(room.playback.source) : null;
  const [localUnloadedKey, setLocalUnloadedKey] = useState<string | null>(null);
  useEffect(() => { setLocalUnloadedKey(null); }, [currentSourceKey]);
  const localMediaUrl = magnetSource ? torrent.mediaUrl : room.playback?.source.kind === 'url'
    ? room.playback.source.url : p2p.mediaUrl ?? localFile.objectUrl;
  const mediaUrl = usingHostPlayback ? null : localMediaUrl;
  const device = useDevicePlayback({
    roomId,
    playback: room.playback,
    mediaUrl,
    torrentMediaUrl: torrent.mediaUrl,
    localFile: localFile.isMatchingFile ? localFile.selection?.file : undefined,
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
    isOwner: room.canControlPlayback,
    notifyWhenUnqueuedEnded: room.isOwner,
    onOwnerCommand: (command) => {
      void room.runCommand(command);
    },
    onOwnerEnded: (duration) => {
      if (room.isOwner) void room.completePlayback(room.playback?.revision, duration);
    },
  });
  function getViewerPositionMs(): number | null {
    if (usingHostPlayback || !room.playback || room.playback.streamSessionId) return null;
    if (youtubeVideoId) {
      return youtubePlayback.isSynchronized && Number.isFinite(youtubePlayback.duration) && youtubePlayback.duration > 0
        ? Math.round(youtubePlayback.currentTime * 1_000) : null;
    }
    const video = device.videoRef.current;
    if (!video || !device.localSourceLoaded || device.localSourceKey !== currentSourceKey ||
      device.localSourceUrl !== mediaUrl || video.readyState < HTMLMediaElement.HAVE_METADATA ||
      !Number.isFinite(video.duration) || video.duration <= 0 || !video.seekable.length) return null;
    return Math.round(video.currentTime * 1_000);
  }
  const loadYouTube = youtubePlayback.load;
  const playerMounted = room.loadState === 'ready' && Boolean(room.queue);
  const youtubeAutoLoadKey = youtubeVideoId && currentSourceKey
    ? `${currentSourceKey}:${room.playback?.currentQueueItemId ?? ''}`
    : null;
  useEffect(() => {
    if (!playerMounted) return;
    if (!youtubeAutoLoadKey || !youtubeVideoId) {
      setYoutubeUnloadedKey(null);
      return;
    }
    if (isYouTubeSourceUnloaded(roomId, youtubeAutoLoadKey)) {
      setYoutubeUnloadedKey(youtubeAutoLoadKey);
      return;
    }
    if (youtubeUnloadedKey === youtubeAutoLoadKey) return;
    if (!youtubePlayback.controlsReady) return;
    if (youtubePlayback.phase !== 'idle' || youtubePlayback.loadedVideoId === youtubeVideoId) return;
    // Let the player reset for this source and attach its host before loading.
    const timer = window.setTimeout(() => { void loadYouTube(); }, 0);
    return () => window.clearTimeout(timer);
  }, [
    loadYouTube,
    playerMounted,
    roomId,
    youtubeAutoLoadKey,
    youtubeUnloadedKey,
    youtubePlayback.controlsReady,
    youtubePlayback.loadedVideoId,
    youtubePlayback.phase,
    youtubeVideoId,
  ]);

  function loadYouTubeFromPrompt() {
    if (youtubeAutoLoadKey) {
      rememberYouTubeSourceUnloaded(roomId, youtubeAutoLoadKey, false);
      setYoutubeUnloadedKey(null);
    }
    void loadYouTube();
  }

  function unloadYouTube() {
    if (youtubeAutoLoadKey) {
      rememberYouTubeSourceUnloaded(roomId, youtubeAutoLoadKey, true);
      setYoutubeUnloadedKey(youtubeAutoLoadKey);
    }
    youtubePlayback.unload();
  }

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

  async function playYouTube(url: string, title: string) {
    const loaded = await room.runCommand({ command: 'load', source: { kind: 'url', url }, title });
    const snapshot = room.getPlaybackSnapshot();
    if (!loaded || snapshot?.source.kind !== 'url' || snapshot.source.url !== url) return;
    setYoutubeBrowse(false);
    setDirectory(null);
    setUsingHostPlayback(false);
    await playChosenMedia(snapshot);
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
      <PlaybackStatusSurface title="Playback">
        <p className="auth-status" role="status" aria-live="polite">
          Connecting to room playback…
        </p>
      </PlaybackStatusSurface>
    );
  }
  if (room.loadState === 'signed-out') {
    return (
      <PlaybackStatusSurface title="Playback">
        <p className="form-message" role="alert">
          Sign in to view room playback.
        </p>
        <Link
          className="button-primary auth-action-link"
          href={`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`}
        >
          Sign in
        </Link>
      </PlaybackStatusSurface>
    );
  }
  if (room.loadState === 'no-access') {
    return (
      <PlaybackStatusSurface title="Playback">
        <p className="form-message" role="status">
          Your access to this room has ended.
        </p>
        <Link className="button-secondary auth-action-link" href="/rooms">
          Back to rooms
        </Link>
      </PlaybackStatusSurface>
    );
  }
  if (room.loadState === 'unavailable' || !room.queue) {
    return (
      <PlaybackStatusSurface title="Playback unavailable">
        <p className="form-message" role="status">
          {room.message || 'Playback service is unavailable.'}
        </p>
        <button className="button-secondary" type="button" onClick={room.retry}>
          Try again
        </button>
      </PlaybackStatusSurface>
    );
  }

  return (
    <section className="playback-panel" aria-labelledby="playback-title">
      {room.syncInterrupted && <PlaybackReconnectNotice onRetry={room.retry} />}
      <PlaybackPlayerView
        onAddMedia={() => { setQueueAddMode(false); setActive('browse'); }}
        onInvite={onInvite}
        emptyMessage={room.message}
        locallyUnloaded={Boolean(currentSourceKey && (localUnloadedKey === currentSourceKey ||
          youtubeAutoLoadKey && youtubeUnloadedKey === youtubeAutoLoadKey))}
        onResume={() => {
          setLocalUnloadedKey(null);
          if (youtubeVideoId) loadYouTubeFromPrompt();
          else if (room.playback?.source.kind === 'local-file') setActive('file');
          else device.loadOnThisDevice();
        }}
        onLoadUrl={async value => {
          const input = value.trim();
          if (!/^[a-z][a-z\d+.-]*:\/\//i.test(input)) {
            if (input.length < 2 || !room.isOwner) return false;
            setYoutubeInitialQuery(input);
            setDirectoryQueueMode(false);
            setDirectory(null);
            setActive(null);
            setYoutubeBrowse(true);
            return true;
          }
          const url = validateMediaUrl(value);
          if (!url) return false;
          const loaded = await room.runCommand({ command: 'load', source: { kind: 'url', url }, title: inferTitle(url) });
          const snapshot = room.getPlaybackSnapshot();
          if (!loaded || !snapshot || snapshot.source.kind !== 'url' || snapshot.source.url !== url) return false;
          await playChosenMedia(snapshot);
          return true;
        }}
        roomId={roomId}
        ownerId={ownerId}
        pictureInPictureActive={pictureInPictureActive}
        onOpenCallMedia={onOpenCallMedia}
        onChooseLocalFile={() => { setQueueAddMode(false); setActive('file'); }}
        title={room.playback?.title || 'Player'}
        browseContent={directory && room.isOwner ? (
          <VideoDirectory provider={directory} onBack={() => setDirectory(null)} busy={room.busy} message={room.message}
            queueMode={directoryQueueMode} onPick={async (url, title) => {
              if (!directoryQueueMode) { await playYouTube(url, title); return; }
              if (await room.addQueueItem({ url, title })) { setDirectory(null); setActive('queue'); }
            }} />
        ) : youtubeBrowse && room.isOwner ? (
          <YouTubePlayerBrowse roomId={roomId} busy={room.busy} message={room.message} queueMode={directoryQueueMode}
            initialQuery={youtubeInitialQuery}
            revision={room.queue.revision} availableSlots={Math.max(0, 100 - room.queue.items.length)}
            onImport={async request => {
              await room.importQueue(request);
              setYoutubeBrowse(false);
              setActive('queue');
            }}
            onClose={() => setYoutubeBrowse(false)} onPlay={(url, title) => {
              if (!directoryQueueMode) { void playYouTube(url, title); return; }
              void room.addQueueItem({ url, title }).then(item => { if (item) { setYoutubeBrowse(false); setActive('queue'); } });
            }} />
        ) : undefined}
        viewerControls={room.playback && !room.playback.streamSessionId && !usingHostPlayback ? (
          <RoomViewerPlayheadsPanel key={roomId} roomId={roomId} revision={room.playback.revision}
            getPositionMs={getViewerPositionMs} />
        ) : undefined}
        connection={room.connection}
        connectionLabel={connectionLabel}
        playback={room.playback}
        isOwner={room.isOwner}
        canControlPlayback={room.canControlPlayback}
        busy={room.busy}
        mediaUrl={mediaUrl}
        localSourceLoaded={
          device.localSourceLoaded && device.localSourceKey === currentSourceKey && device.localSourceUrl === mediaUrl
        }
        youtubeVideoId={youtubeVideoId}
        showYouTubeLoadAction={Boolean(youtubeVideoId && youtubePlayback.phase === 'idle')}
        youtubePlayback={youtubePlayback}
        onLoadYouTube={loadYouTubeFromPrompt}
        onUnloadYouTube={unloadYouTube}
        localMessage={device.localMessage}
        videoRef={device.videoRef}
        currentTime={youtubeVideoId ? youtubePlayback.currentTime : device.currentTime}
        duration={youtubeVideoId ? youtubePlayback.duration : device.duration}
        rateInput={room.rateInput}
        onLoadedMetadata={device.onLoadedMetadata}
        onTimeUpdate={device.onTimeUpdate}
        onVideoEnded={(duration) => {
          if (room.playback && playbackSourceKey(room.playback.source) === currentSourceKey) {
            void room.completePlayback(room.playback.revision, duration);
          }
        }}
        onVideoError={device.onVideoError}
        onLoadOnThisDevice={device.loadOnThisDevice}
        onPlayOnThisDevice={() => void device.startLocalPlayback()}
        onCatchUpLocally={() => youtubeVideoId ? youtubePlayback.catchUpLocally() : device.catchUpLocally()}
        onUnloadOnThisDevice={() => { setLocalUnloadedKey(currentSourceKey); device.unloadOnThisDevice(); }}
        onTogglePlayback={() => {
          if (youtubeVideoId) {
            const nextPlaying = youtubePlayback.togglePlayback();
            if (nextPlaying !== null) {
              void room.runCommand({ command: nextPlaying ? 'play' : 'pause' });
            }
            return;
          }
          const shouldPlay = !room.playback?.isPlaying;
          const video = device.videoRef.current;
          if (shouldPlay && video && Number.isFinite(video.duration) && video.duration > 0 &&
            (video.ended || video.currentTime >= video.duration - 0.1)) {
            device.setCurrentPosition(0);
            void device.startLocalPlayback();
            void (async () => {
              if (await room.runCommand({ command: 'seek', positionMs: 0 })) {
                await room.runCommand({ command: 'play' });
              }
            })();
            return;
          }
          if (shouldPlay) void device.startLocalPlayback();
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
        onToggleWorkspaceFullscreen={onToggleWorkspaceFullscreen}
        onFullscreenModeChange={onFullscreenModeChange}
      />

      <MediaShelf
        onOpenDirectory={provider => { setDirectoryQueueMode(queueAddMode); setActive(null); setYoutubeBrowse(false); setDirectory(provider); }}
        onOpenYouTube={() => { setYoutubeInitialQuery(''); setDirectoryQueueMode(queueAddMode); setActive(null); setDirectory(null); setYoutubeBrowse(true); }}
        onOpenActivity={onOpenActivity}
        onOpenService={onOpenService}
        onOpenCallMedia={onOpenCallMedia}
        onOpenBrowser={onOpenBrowser}
        owner={room.isOwner}
        count={room.queue.items.length}
        message={room.message}
        active={active}
        onChange={changeMediaTab}
        onAddMedia={() => {
          setYoutubeBrowse(false);
          setQueueAddMode(false);
          setActive('browse');
        }}
        onAddToQueue={() => {
          setQueueAddMode(true);
          setActive('link');
        }}
        queueMode={queueAddMode}
        queue={
          <PlaybackQueuePanel
            roomId={roomId}
            isOwner={room.isOwner}
            busy={room.busy}
            queue={room.queue}
            view={active === 'link' ? 'link' : 'queue'}
            queueMode={queueAddMode}
            currentQueueItemId={room.playback?.currentQueueItemId ?? null}
            sourceUrlInput={room.sourceUrlInput}
            titleInput={room.titleInput}
            onSourceUrlChange={room.setSourceUrlInput}
            onTitleChange={room.setTitleInput}
            onPlayLink={() => void playLink()}
            onAddQueueItem={async () => {
              if (await room.addQueueItem()) {
                setQueueAddMode(false);
                setActive('queue');
              }
            }}
            onImportQueue={room.importQueue}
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
            queueMode={queueAddMode}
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
              currentTitle={room.playback?.title ?? null}
              selectedSource={localFile.selection?.source ?? null}
              fileName={localFile.fileName}
              fingerprinting={localFile.fingerprinting}
              error={localFile.error}
              isMatchingFile={localFile.isMatchingFile}
              queueMode={queueAddMode}
              onFileSelected={(file) => void localFile.selectFile(file)}
              onClear={localFile.clear}
              onReturnToPlayer={() => setActive(null)}
              onShare={(source, title) => {
                setActive(null);
                void room.runCommand({ command: 'load', source, title });
              }}
              onQueue={queueLocalFile}
            />
            <RoomP2pPlaybackControls
              visible={room.loadState === 'ready' && room.playback?.source.kind === 'local-file'}
              owner={room.isOwner}
              hasFile={localFile.isMatchingFile}
              phase={p2p.phase}
              error={p2p.error}
              onStart={p2p.start}
              onStop={p2p.stop}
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
              onUseHostPlayback={() => { p2p.stop(); torrent.stop(); playbackStream.setUsingHostPlayback(true); }}
              onUseLocalPlayback={() => playbackStream.setUsingHostPlayback(false)}
            />
          </>
        }
      />
      {!usingHostPlayback && localFile.isMatchingFile && device.localSourceLoaded ?
        <LocalTranscodeAudioControl transcode={device.transcode} /> : null}
      <RoomTorrentPlaybackControls visible={Boolean(magnetSource)} phase={torrent.phase} error={torrent.error}
        choices={torrent.choices} onStart={torrent.start} onStop={torrent.stop} onSelect={torrent.select}
        onShare={room.isOwner && magnetSource ? (index) => shareRoomTorrentVideo(
          magnetSource, index, room.getPlaybackSnapshot, room.runCommand,
        ) : undefined} />
      <RoomHlsPublishControls roomId={roomId} owner={room.isOwner} playback={room.playback}
        file={localFile.isMatchingFile ? localFile.selection?.file ?? null : null}
        videoRef={device.videoRef} runCommand={room.runCommand} onLoadRelay={device.loadSourceOnThisDevice}
        getPlaybackSnapshot={room.getPlaybackSnapshot}
        audioTrackId={device.transcode.audio.phase === 'ready' ? device.transcode.audio.selectedId : undefined}
        audioSelectionBusy={device.transcode.audio.phase === 'starting' || device.transcode.audio.switching} />
      {room.message && !active ? (
        <p className="playback-feedback-toast" role="status" aria-live="polite">{room.message}</p>
      ) : null}
    </section>
  );
}
