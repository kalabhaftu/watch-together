import { DesktopPlaybackPlayer } from './DesktopPlaybackPlayer';
import { DesktopPlaybackQueue } from './DesktopPlaybackQueue';
import { DesktopPlaybackSourceForm } from './DesktopPlaybackSourceForm';
import { DesktopLocalFileSourcePicker } from './DesktopLocalFileSourcePicker';
import { useDesktopLocalMedia } from './useDesktopLocalMedia';
import { useDesktopLocalFilePlayback } from './useDesktopLocalFilePlayback';
import { useDesktopWatchHistoryRecording } from './useDesktopWatchHistoryRecording';
import { useDesktopPlaybackController } from './useDesktopPlaybackController';
import { useDesktopPlaybackActions } from './useDesktopPlaybackActions';
import { useDesktopPlaybackSourceForm } from './useDesktopPlaybackSourceForm';
import { useDesktopLocalSubtitleTrack } from './useDesktopLocalSubtitleTrack';
import { useDesktopHlsMediaSource } from './useDesktopHlsMediaSource';
import { DesktopHlsQualityControl } from './DesktopHlsQualityControl';
import { DesktopHlsAudioTrackControl } from './DesktopHlsAudioTrackControl';
import type { DesktopPlaybackSettingsState } from './useDesktopPlaybackSettings';
import { useDesktopPlaybackStream } from './useDesktopPlaybackStream';
import { DesktopPlaybackStreamControls } from './DesktopPlaybackStreamControls';

export function DesktopPlayback({ roomId, role, playbackSettings }: { roomId: string; role: string; playbackSettings: DesktopPlaybackSettingsState }) {
  const room = useDesktopPlaybackController({ roomId, role });
  const localFile = useDesktopLocalFilePlayback(room.playback);
  const subtitleMediaKey = room.playback?.source.kind === 'url'
    ? `${room.playback.currentQueueItemId ?? ''}|${room.playback.source.url}`
    : room.playback?.source.kind === 'local-file' && localFile.objectUrl
      ? `${room.playback.currentQueueItemId ?? ''}|${room.playback.source.fingerprint.digestHex}|${localFile.objectUrl}`
      : null;
  const subtitles = useDesktopLocalSubtitleTrack(subtitleMediaKey);
  const media = useDesktopLocalMedia({
    playback: room.playback,
    localFileUrl: localFile.objectUrl,
    getPlaybackSnapshot: room.getPlaybackSnapshot,
    getServerOffsetMs: room.getServerOffsetMs,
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
    onPlaybackError: media.onVideoError,
  });
  const actions = useDesktopPlaybackActions({ room, media });
  const sourceForm = useDesktopPlaybackSourceForm({
    onLoadSource: room.loadSource,
    onAddToQueue: room.addQueueItem,
  });
  const playbackSourceUrl = room.playback?.source.kind === 'url' ? room.playback.source.url : null;
  useDesktopWatchHistoryRecording({
    videoRef: media.videoRef,
    enabled: Boolean(playbackSourceUrl && media.localPlayerReady),
    sourceUrl: media.localPlayerReady ? playbackSourceUrl : null,
    title: media.localPlayerReady && playbackSourceUrl ? room.playback?.title ?? null : null,
  });

  const canPlayNext = Boolean(room.queue && room.playback && room.queue.items[room.queue.items.findIndex((item) => item.id === room.playback?.currentQueueItemId) + 1]);

  return (
    <article className="desktop-playback-card" aria-labelledby="desktop-playback-title">
      <header className="desktop-playback-heading">
        <div>
          <p className="eyebrow">Shared playback</p>
          <h2 id="desktop-playback-title">Watch together</h2>
          <p>Shared controls update this room. Each device can load media locally, or guests can watch an owner’s host stream.</p>
        </div>
        <div className={`desktop-playback-status is-${room.syncState}`} role="status" aria-live="polite">
          <span aria-hidden="true" />{room.syncState === 'loading' ? 'Connecting' : room.syncState === 'connected' ? 'Connected' : 'Reconnecting'}
        </div>
      </header>

      {!isWatchingHostStream ? <DesktopPlaybackPlayer
        roomId={roomId}
        playback={room.playback}
        isOwner={room.isOwner}
        busy={room.busy}
        localPlayerReady={media.localPlayerReady}
        mediaUrl={media.mediaUrl}
        mediaSourceKey={media.mediaSourceKey}
        videoRef={media.videoRef}
        currentTime={media.localPlayerReady
          ? media.currentTime
          : room.getExpectedPositionSeconds() ?? (room.playback?.positionMs ?? 0) / 1_000}
        duration={media.duration}
        seekDraft={room.seekDraft}
        localVolume={media.localVolume}
        onLoadOnThisDevice={media.loadOnThisDevice}
        onLocalPlay={media.handleLocalPlay}
        onTogglePlayback={() => void (room.playback?.isPlaying ? actions.onSharedPause() : actions.onSharedPlay())}
        onSeek={(timeSeconds) => void actions.seekToPosition(timeSeconds)}
        onTimeUpdate={media.onTimeUpdate}
        onLoadedMetadata={media.onLoadedMetadata}
        onVideoError={media.onVideoError}
        onEnded={() => {
          if (room.playback && !room.playback.loop && room.isOwner && room.playback.currentQueueItemId) void actions.playNext();
        }}
        onVolumeChange={media.setVolume}
        onSeekDraftChange={room.setSeekDraft}
        onCommitSeek={() => void actions.commitSeek()}
        subtitles={subtitles}
      /> : null}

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
        </div>
      ) : null}

      {room.playback ? (
        <div className="desktop-playback-controls">
          {room.isOwner ? (
            <>
              <button className="primary-button" type="button" onClick={() => void (room.playback!.isPlaying ? actions.onSharedPause() : actions.onSharedPlay())} disabled={room.busy}>
                {room.busy ? 'Updating…' : room.playback.isPlaying ? 'Pause room' : 'Play room'}
              </button>
              <label className="desktop-playback-rate">Speed
                <select value={room.playback.playbackRate} onChange={(event) => void room.sendCommand('rate', { playbackRate: Number(event.currentTarget.value) })} disabled={room.busy}>
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
                </select>
              </label>
              <label className="desktop-playback-loop"><input type="checkbox" checked={room.playback.loop} onChange={(event) => void room.sendCommand('loop', { loopValue: event.currentTarget.checked })} disabled={room.busy} /> Loop room media</label>
            </>
          ) : (
            <p className="desktop-playback-member-note">The room owner controls shared playback. {room.playback.source.kind === 'local-file' ? 'Choose the matching local video below to watch on this device.' : 'You can load the URL and adjust volume on this device.'}</p>
          )}
        </div>
      ) : null}

      {room.actionError || sourceForm.validationError ? <p className="desktop-playback-error" role="alert">{room.actionError || sourceForm.validationError}</p> : null}

      {room.refreshError ? (
        <div className="desktop-playback-error-row" role="alert"><span>{room.refreshError}</span><button className="text-button" type="button" onClick={() => void room.refresh(true)}>Retry</button></div>
      ) : null}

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

      {room.queue ? (
        <DesktopPlaybackQueue
          queue={room.queue}
          playback={room.playback}
          isOwner={room.isOwner}
          busy={room.busy}
          canPlayNext={canPlayNext}
          onPlayNext={() => void actions.playNext()}
          onRemoveItem={(itemId) => void room.removeQueueItem(itemId)}
        />
      ) : null}

      {media.localMessage ? <p className="desktop-playback-local-note" role="status" aria-live="polite">{media.localMessage}</p> : null}
      <p className="desktop-playback-sync-note">Playback syncs while this room is open and the desktop app is visible. Updates pause when the app is hidden.</p>
    </article>
  );
}
