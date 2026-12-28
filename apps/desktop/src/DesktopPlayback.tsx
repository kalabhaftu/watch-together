import { DesktopVideoDirectory } from './DesktopVideoDirectory';
import type { Directory } from '../../../packages/media-catalog/video-directory';
import { AddCircleIcon, Playlist01Icon } from '@hugeicons/core-free-icons';
import { useEffect, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { DesktopPlaybackPlayer } from './DesktopPlaybackPlayer';
import { DesktopPlaybackQueue } from './DesktopPlaybackQueue';
import { DesktopRoomQueueSuggestions } from './DesktopRoomQueueSuggestions';
import { DesktopPlaybackSourceForm } from './DesktopPlaybackSourceForm';
import { DesktopLocalFileSourcePicker } from './DesktopLocalFileSourcePicker';
import { useDesktopLocalMedia } from './useDesktopLocalMedia';
import { useDesktopLocalFilePlayback } from './useDesktopLocalFilePlayback';
import { useDesktopWatchHistoryRecording } from './useDesktopWatchHistoryRecording';
import { useDesktopYouTubeWatchHistoryRecording } from './useDesktopYouTubeWatchHistoryRecording';
import { useDesktopPlaybackController } from './useDesktopPlaybackController';
import { useDesktopPlaybackActions } from './useDesktopPlaybackActions';
import { useDesktopPlaybackSourceForm } from './useDesktopPlaybackSourceForm';
import { useDesktopLocalSubtitleTrack } from './useDesktopLocalSubtitleTrack';
import { useDesktopHlsMediaSource } from './useDesktopHlsMediaSource';
import { DesktopHlsQualityControl } from './DesktopHlsQualityControl';
import { DesktopHlsAudioTrackControl } from './DesktopHlsAudioTrackControl';
import { DesktopHlsAudioOnlyControl } from './DesktopHlsAudioOnlyControl';
import type { DesktopPlaybackSettingsState } from './useDesktopPlaybackSettings';
import { useDesktopPlaybackStream } from './useDesktopPlaybackStream';
import { DesktopPlaybackStreamControls } from './DesktopPlaybackStreamControls';
import { youtubeVideoIdFromUrl, youtubeWatchUrlFromVideoId } from '../../../packages/contracts/youtube-playback';
import { useDesktopYouTubePlayback } from './useDesktopYouTubePlayback';
import { openDesktopYouTubeExternal } from './desktop-youtube-external-links';
import { useDesktopPlaybackDucking } from './useDesktopPlaybackDucking';
import { DesktopPlaybackDuckingControl } from './DesktopPlaybackDuckingControl';
import { DesktopPlaybackCatchUp } from './DesktopPlaybackCatchUp';
import { getDuckedPlaybackVolume } from '../../../packages/contracts/playback-ducking';
import { DesktopRoomMediaCatalog } from './DesktopRoomMediaCatalog';
import { DesktopRoomPlayActivity } from './DesktopRoomPlayActivity';
import type { RoomActivityKind } from '../../../packages/contracts/room-activities';
import { useDesktopRoomMediaPlayback } from './useDesktopRoomMediaPlayback';
import { useDesktopQueuePlaybackSubtitles } from './useDesktopQueuePlaybackSubtitles';
import { DesktopQueueSubtitleManager } from './DesktopQueueSubtitleManager';
import { useDesktopPeerPlayback } from './useDesktopPeerPlayback';
import { DesktopPeerPlaybackControls } from './DesktopPeerPlaybackControls';
import { DesktopRoomHlsPublishPanel } from './DesktopRoomHlsPublishPanel';

export function DesktopPlayback({ roomId, role, accountId, ownerId, playbackSettings, voiceConnected, remoteSpeaking }: {
  roomId: string; role: string; accountId: string; ownerId: string; playbackSettings: DesktopPlaybackSettingsState;
  voiceConnected: boolean; remoteSpeaking: boolean;
}) {
  const room = useDesktopPlaybackController({ roomId, role });
  const [activity, setActivity] = useState<RoomActivityKind | 'current' | null>(null);
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [activityControlsTarget, setActivityControlsTarget] = useState<HTMLDivElement | null>(null);
  const sourceDisclosure = useRef<HTMLDetailsElement>(null);
  const ducking = useDesktopPlaybackDucking(roomId, voiceConnected, remoteSpeaking);
  const shouldDuck = ducking.ducking && room.playback?.isPlaying === true;
  const localFile = useDesktopLocalFilePlayback(room.playback);
  const peer = useDesktopPeerPlayback({
    roomId, ownerId, isOwner: room.isOwner,
    fingerprint: room.playback?.source.kind === 'local-file' ? room.playback.source.fingerprint.digestHex : null,
    revision: room.playback?.source.kind === 'local-file' ? room.playback.revision : null,
    file: localFile.isMatchingFile ? localFile.selection?.file ?? null : null,
  });
  const youtubeVideoId = room.playback?.source.kind === 'url'
    ? youtubeVideoIdFromUrl(room.playback.source.url)
    : null;
  const youtubePlayback = useDesktopYouTubePlayback({
    controlsMode: playbackSettings.youtubeControlsMode,
    roomId,
    videoId: youtubeVideoId,
    playback: room.playback,
    getPlaybackSnapshot: room.getPlaybackSnapshot,
    getExpectedPositionSeconds: room.getExpectedPositionSeconds,
    isOwner: room.canControlPlayback,
    onOwnerCommand: (command) => {
      if (command.command === 'rate') void room.sendCommand('rate', { playbackRate: command.playbackRate });
      else if (command.command === 'seek') void room.sendCommand('seek', { positionMs: command.positionMs });
      else void room.sendCommand(command.command);
    },
    onOwnerEnded: (duration) => { void room.completePlayback(room.playback?.revision, duration); },
  });
  const setYouTubeVolumeMultiplier = youtubePlayback.setPlaybackVolumeMultiplier;
  useEffect(() => {
    if (!youtubeVideoId) return;
    setYouTubeVolumeMultiplier(getDuckedPlaybackVolume(1, shouldDuck));
    return () => setYouTubeVolumeMultiplier(1);
  }, [setYouTubeVolumeMultiplier, shouldDuck, youtubeVideoId, youtubePlayback.phase]);
  const subtitleMediaKey = room.playback?.source.kind === 'url' && !youtubeVideoId
    ? `${room.playback.currentQueueItemId ?? ''}|${room.playback.source.url}`
    : room.playback?.source.kind === 'local-file' && localFile.objectUrl
      ? `${room.playback.currentQueueItemId ?? ''}|${room.playback.source.fingerprint.digestHex}|${localFile.objectUrl}`
      : null;
  const subtitles = useDesktopLocalSubtitleTrack(subtitleMediaKey);
  const roomMedia = useDesktopRoomMediaPlayback(roomId, room.playback?.source.kind === 'url' ? room.playback.source.url : null, accountId);
  const [queueSubtitleRevision, setQueueSubtitleRevision] = useState(0);
  const queueSubtitleItemId = room.playback?.source.kind === 'url' && !roomMedia.isRoomMedia && !youtubeVideoId
    ? room.playback.currentQueueItemId : null;
  const queueSubtitles = useDesktopQueuePlaybackSubtitles(roomId, queueSubtitleItemId, accountId, queueSubtitleRevision);
  const media = useDesktopLocalMedia({
    playback: room.playback,
    localFileUrl: peer.mediaUrl ?? localFile.objectUrl,
    roomMedia: { isRoomMedia: roomMedia.isRoomMedia, url: roomMedia.url },
    getPlaybackSnapshot: room.getPlaybackSnapshot,
    getServerOffsetMs: room.getServerOffsetMs,
    ducking: shouldDuck,
  });
  const streamFingerprint = room.playback?.source.kind === 'local-file'
    ? room.playback.source.fingerprint.digestHex
    : null;
  const stream = useDesktopPlaybackStream({
    roomId,
    sourceFingerprint: streamFingerprint,
    streamSessionId: room.playback?.streamSessionId ?? null,
    isOwner: room.isOwner,
    localSourceLoaded: media.localPlayerReady,
    videoRef: media.videoRef,
  });
  const isWatchingHostStream = !room.isOwner &&
    (stream.phase === 'connected' || stream.phase === 'reconnecting');
  const hls = useDesktopHlsMediaSource({
    sourceUrl: media.mediaUrl,
    enabled: media.localPlayerReady,
    videoRef: media.videoRef,
    accountQualityMode: playbackSettings.dataSaverMode,
    onPlaybackError: () => { if (!roomMedia.fallbackToOriginal()) media.onVideoError(); },
  });
  const actions = useDesktopPlaybackActions({ room, media });
  async function playSelectedQueueItem(itemId: string) {
    const result = await room.playNext(itemId);
    if (result !== 'success') return;
    const selected = room.getPlaybackSnapshot();
    if (!selected || selected.currentQueueItemId !== itemId) return;
    if (selected.source.kind === 'local-file') {
      if (localFile.source?.kind !== 'local-file' ||
        localFile.source.fingerprint.digestHex !== selected.source.fingerprint.digestHex) return;
    } else if (!youtubeVideoIdFromUrl(selected.source.url)) {
      media.loadOnThisDevice(selected.source.url);
    }
    if (!selected.isPlaying) await room.sendCommand('play');
  }
  const sourceForm = useDesktopPlaybackSourceForm({
    onLoadSource: room.loadSource,
    onAddToQueue: room.addQueueItem,
  });
  const playbackSourceUrl = room.playback?.source.kind === 'url' ? room.playback.source.url : null;
  useDesktopWatchHistoryRecording({
    videoRef: media.videoRef,
    enabled: Boolean(playbackSourceUrl && !roomMedia.isRoomMedia && media.localPlayerReady && !youtubeVideoId),
    expectedAccountId: accountId,
    sourceUrl: media.localPlayerReady && !roomMedia.isRoomMedia && !youtubeVideoId ? playbackSourceUrl : null,
    title: media.localPlayerReady && playbackSourceUrl ? room.playback?.title ?? null : null,
  });
  useDesktopYouTubeWatchHistoryRecording({
    enabled: Boolean(youtubeVideoId && youtubePlayback.phase === 'ready' && youtubePlayback.loadedVideoId === youtubeVideoId),
    expectedAccountId: accountId,
    sourceUrl: youtubeWatchUrlFromVideoId(youtubeVideoId),
    title: room.playback?.title ?? null,
    currentTimeSeconds: youtubePlayback.currentTime,
    durationSeconds: youtubePlayback.duration,
    isSynchronized: youtubePlayback.isSynchronized,
    progressFlushSequence: youtubePlayback.progressFlushSequence,
    isPlayerPlaying: youtubePlayback.isPlaying,
  });

  const canPlayNext = Boolean(room.queue && room.playback && room.queue.items[room.queue.items.findIndex((item) => item.id === room.playback?.currentQueueItemId) + 1]);
  const youtubeRateOptions = youtubeVideoId ? youtubePlayback.playbackRates ?? [1] : [0.5, 0.75, 1, 1.25, 1.5, 2];
  const selectedPlaybackRate = room.playback && youtubeVideoId && !youtubeRateOptions.includes(room.playback.playbackRate)
    ? youtubeRateOptions.includes(1) ? 1 : youtubeRateOptions[0] ?? 1
    : room.playback?.playbackRate ?? 1;

  return (
    <article className="desktop-playback-card" aria-labelledby="desktop-playback-title">
      <header className="desktop-playback-heading">
        <div>
          <h2 id="desktop-playback-title">Playback</h2>
        </div>
        <div className={`desktop-playback-status is-${room.syncState}`} role="status" aria-live="polite">
          <span aria-hidden="true" />{room.syncState === 'loading' ? 'Connecting' : room.syncState === 'connected' ? 'Connected' : 'Reconnecting'}
        </div>
      </header>
      <DesktopPlaybackDuckingControl enabled={ducking.enabled} onChange={ducking.setEnabled} />

      {activity && <div className="desktop-activity-toolbar">
        <button className="secondary-button" type="button" onClick={() => setActivity(null)}>Player</button>
        <div ref={setActivityControlsTarget} />
      </div>}
      {activity && <div className="desktop-activity-stage">
        <DesktopRoomPlayActivity key={activity} roomId={roomId} accountId={accountId} roomOwner={room.isOwner}
          initialKind={activity === 'current' ? undefined : activity} onClose={() => setActivity(null)}
          controlsTarget={activityControlsTarget} />
      </div>}
      {directory && <div className="desktop-activity-stage">
        <DesktopVideoDirectory provider={directory} onBack={() => setDirectory(null)} busy={room.busy} message={room.actionError}
          onPick={async (url, title) => {
            const result = await room.loadSource(url, title);
            const selected = room.getPlaybackSnapshot();
            if (result !== 'success' || selected?.source.kind !== 'url' || selected.source.url !== url) return;
            setDirectory(null); media.loadOnThisDevice(url);
            if (!selected.isPlaying) await room.sendCommand('play');
          }} />
      </div>}
      <div hidden={Boolean(activity || directory)}>
      {!isWatchingHostStream ? <DesktopPlaybackPlayer
        roomId={roomId}
        playback={room.playback}
        canControlPlayback={room.canControlPlayback}
        busy={room.busy}
        localPlayerReady={media.localPlayerReady}
        youtubeVideoId={youtubeVideoId}
        youtubePlayback={youtubePlayback}
        mediaUrl={media.mediaUrl}
        mediaSourceKey={media.mediaSourceKey}
        videoRef={media.videoRef}
        currentTime={youtubeVideoId
          ? youtubePlayback.currentTime
          : media.localPlayerReady
          ? media.currentTime
          : room.getExpectedPositionSeconds() ?? (room.playback?.positionMs ?? 0) / 1_000}
        duration={youtubeVideoId ? youtubePlayback.duration : media.duration}
        seekDraft={room.seekDraft}
        localVolume={media.localVolume}
        onLoadOnThisDevice={(sourceUrl) => {
          if (youtubeVideoId) void youtubePlayback.load();
          else media.loadOnThisDevice(sourceUrl);
        }}
        onLoadYouTube={() => void youtubePlayback.load()}
        onOpenYouTubeExternal={(destination) => openDesktopYouTubeExternal(destination, destination === 'video' ? youtubeVideoId ?? undefined : undefined)}
        onLocalPlay={media.handleLocalPlay}
        onTogglePlayback={() => void (room.playback?.isPlaying ? actions.onSharedPause() : actions.onSharedPlay())}
        onSeek={(timeSeconds) => {
          if (youtubeVideoId) {
            youtubePlayback.seek(timeSeconds);
            void room.sendCommand('seek', { positionMs: Math.max(0, Math.round(timeSeconds * 1_000)) });
          } else void actions.seekToPosition(timeSeconds);
        }}
        onTimeUpdate={media.onTimeUpdate}
        onLoadedMetadata={media.onLoadedMetadata}
        onVideoError={() => { if (!roomMedia.fallbackToOriginal()) media.onVideoError(); }}
        onEnded={(duration) => {
          void room.completePlayback(room.playback?.revision, duration);
        }}
        onVolumeChange={media.setVolume}
        onSeekDraftChange={room.setSeekDraft}
        onCommitSeek={() => {
          const position = room.seekDraft;
          if (position === null) return;
          if (youtubeVideoId) {
            youtubePlayback.seek(position);
            void room.sendCommand('seek', { positionMs: Math.max(0, Math.round(position * 1_000)) });
          } else void actions.commitSeek();
        }}
        subtitles={subtitles}
        isRoomMedia={roomMedia.isRoomMedia}
        sharedSubtitles={roomMedia.isRoomMedia && roomMedia.access ? roomMedia.subtitles : queueSubtitleItemId ? queueSubtitles : undefined}
      /> : null}
      {room.isOwner && queueSubtitleItemId && !isWatchingHostStream && <DesktopQueueSubtitleManager
        key={`${accountId}:${roomId}:${queueSubtitleItemId}`} roomId={roomId} itemId={queueSubtitleItemId}
        accountId={accountId} onChanged={() => setQueueSubtitleRevision((value) => value + 1)} />}
      {roomMedia.error && !isWatchingHostStream && <p role="alert">{roomMedia.error} <button className="text-button" type="button" onClick={roomMedia.retry}>Retry</button></p>}

      {room.playback && !isWatchingHostStream ? <DesktopPlaybackCatchUp
        videoRef={media.videoRef}
        localReady={media.localPlayerReady}
        mediaSourceKey={media.mediaSourceKey}
        youtubeId={youtubeVideoId}
        youtube={youtubePlayback}
        getPlaybackSnapshot={room.getPlaybackSnapshot}
        getExpectedPositionSeconds={room.getExpectedPositionSeconds}
      /> : null}

      {room.playback?.source.kind === 'local-file' ? (
        <DesktopPeerPlaybackControls owner={room.isOwner} hasFile={localFile.isMatchingFile} peer={peer} />
      ) : null}
      {room.isOwner && <DesktopRoomHlsPublishPanel roomId={roomId} accountId={accountId} room={room}
        file={localFile.isMatchingFile ? localFile.selection?.file ?? null : null} videoRef={media.videoRef} />}
      {room.playback?.source.kind === 'local-file' ? (
        <DesktopPlaybackStreamControls
          isOwner={room.isOwner}
          streamAvailable={Boolean(room.playback.streamSessionId)}
          localSourceLoaded={media.localPlayerReady}
          stream={stream}
          onUseLocalCopy={() => void stream.stop()}
        />
      ) : null}

      {hls.isHlsMediaSource && media.localPlayerReady ? (
        <div className="desktop-hls-controls" role="group" aria-label="Local HLS playback options">
          <DesktopHlsQualityControl
            isHlsMediaSource={hls.isHlsMediaSource}
            qualityLevels={hls.qualityLevels}
            currentLevelBitrateBps={hls.currentLevelBitrateBps}
            qualityMode={hls.qualityMode}
            qualitySupport={hls.qualitySupport}
            networkQualityCap={hls.networkQualityCap}
            networkCapApplied={hls.networkCapApplied}
            accountQualityMode={playbackSettings.dataSaverMode}
            accountQualityReady={!playbackSettings.loading && !playbackSettings.error}
            accountQualityError={playbackSettings.error}
            onRetryAccountQuality={playbackSettings.reload}
            onQualityModeChange={hls.setQualityMode}
          />
          <DesktopHlsAudioTrackControl
            isHlsMediaSource={hls.isHlsMediaSource}
            qualitySupport={hls.qualitySupport}
            tracks={hls.audioTracks}
            selectedTrackId={hls.selectedAudioTrackId}
            onTrackChange={hls.setAudioTrack}
          />
          <DesktopHlsAudioOnlyControl available={hls.audioOnlyAvailable} enabled={hls.audioOnly} onChange={hls.setAudioOnly} />
        </div>
      ) : null}

      {room.playback && !(youtubeVideoId && youtubePlayback.controlsMode === 'youtube') ? (
        <div className="desktop-playback-controls">
          {room.canControlPlayback ? (
            <>
              <button className="primary-button" type="button" onClick={() => void (room.playback!.isPlaying ? actions.onSharedPause() : actions.onSharedPlay())} disabled={room.busy}>
                {room.busy ? 'Updating…' : room.playback.isPlaying ? 'Pause room' : 'Play room'}
              </button>
              <label className="desktop-playback-rate">Speed
                <select value={selectedPlaybackRate} onChange={(event) => void room.sendCommand('rate', { playbackRate: Number(event.currentTarget.value) })} disabled={room.busy || Boolean(youtubeVideoId && youtubePlayback.playbackRates === null)}>
                  {youtubeRateOptions.map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
                </select>
              </label>
              {youtubeVideoId && youtubePlayback.rateWarning ? <p className="desktop-youtube-rate-warning" role="status">{youtubePlayback.rateWarning}</p> : null}
              {room.isOwner && <label className="desktop-playback-loop"><input type="checkbox" checked={room.playback.loop} onChange={(event) => void room.sendCommand('loop', { loopValue: event.currentTarget.checked })} disabled={room.busy} /> Loop room media</label>}
            </>
          ) : (
            <p className="desktop-playback-member-note">Shared playback is controlled by the room owner. {room.playback.source.kind === 'local-file' ? 'Choose the matching local video below to watch on this device.' : 'You can load the URL and adjust volume on this device.'}</p>
          )}
        </div>
      ) : null}

      {room.actionError || sourceForm.validationError ? <p className="desktop-playback-error" role="alert">{room.actionError || sourceForm.validationError}</p> : null}

      {room.refreshError ? (
        <div className="desktop-playback-error-row" role="alert"><span>{room.refreshError}</span><button className="text-button" type="button" onClick={() => void room.refresh(true)}>Retry</button></div>
      ) : null}
      </div>

      <DesktopRoomMediaCatalog accountId={accountId} canAdd={room.isOwner} busy={room.busy}
        onShareMedia={(assetId) => room.shareLibraryMedia(assetId, accountId)}
        onOpenDirectory={provider => { setActivity(null); setDirectory(provider); }}
        onOpenActivity={(kind) => { setDirectory(null); setActivity(kind ?? 'current'); }} onSource={(source) => {
        setActivity(null); setDirectory(null);
        if (source === 'call') {
          requestAnimationFrame(() => document.getElementById('desktop-room-voice-title')?.scrollIntoView({ block: 'start' }));
          return;
        }
        const disclosure = sourceDisclosure.current;
        if (!disclosure) return;
        disclosure.open = true;
        requestAnimationFrame(() => {
          const target = disclosure.querySelector<HTMLElement>(source === 'link' ? '.desktop-playback-source-form input[type="url"]' : '.desktop-local-file-select input');
          target?.focus();
          disclosure.scrollIntoView({ block: 'nearest' });
        });
      }} />

      {(room.isOwner || room.playback?.source.kind === 'local-file') && (
        <details ref={sourceDisclosure} className="desktop-playback-disclosure" open={!room.isOwner}>
          <summary><HugeiconsIcon icon={AddCircleIcon} size={19} aria-hidden />{room.isOwner ? 'Add media' : 'Local file'}</summary>
          <DesktopLocalFileSourcePicker
            isOwner={room.isOwner}
            busy={room.busy}
            currentSource={room.playback?.source ?? null}
            selectedSource={localFile.source}
            fileName={localFile.fileName}
            fingerprinting={localFile.fingerprinting}
            error={localFile.error}
            isMatchingFile={localFile.isMatchingFile}
            onFileSelected={(file) => void localFile.selectFile(file)}
            onClear={localFile.clear}
            onShare={(source, title) => {
              sourceForm.clearValidationError();
              void actions.shareLocalFile(source, title);
            }}
          />

          {room.isOwner ? (
            <DesktopPlaybackSourceForm
              busy={room.busy}
              queue={room.queue}
              sourceUrlInput={sourceForm.sourceUrlInput}
              titleInput={sourceForm.titleInput}
              onSourceUrlChange={sourceForm.setSourceUrlInput}
              onTitleChange={sourceForm.setTitleInput}
              onSubmit={sourceForm.onSubmit}
              onAddToQueue={sourceForm.onAddQueueItem}
            />
          ) : null}

        </details>
      )}

      <details className="desktop-playback-disclosure">
        <summary><HugeiconsIcon icon={Playlist01Icon} size={19} aria-hidden />Queue {room.queue ? `· ${room.queue.items.length}` : ''}</summary>
      {room.queue ? (
        <DesktopPlaybackQueue
          roomId={roomId}
          queue={room.queue}
          playback={room.playback}
          isOwner={room.isOwner}
          busy={room.busy}
          canPlayNext={canPlayNext}
          onPlayNext={() => void actions.playNext()}
          onPlayItem={(itemId) => void playSelectedQueueItem(itemId)}
          onMoveItem={(itemId, direction) => void room.moveQueueItem(itemId, direction)}
          onRemoveItem={(itemId) => void room.removeQueueItem(itemId)}
          onImport={room.importQueueItems}
        />
      ) : null}

      <DesktopRoomQueueSuggestions
        roomId={roomId}
        accountId={accountId}
        isOwner={room.isOwner}
        onApproved={() => void room.refresh(true, true)}
      />

      </details>

      {media.localMessage ? <p className="desktop-playback-local-note" role="status" aria-live="polite">{media.localMessage}</p> : null}
      <p className="desktop-playback-sync-note">Playback syncs while this room is open and the desktop app is visible. Updates pause when the app is hidden.</p>
    </article>
  );
}
