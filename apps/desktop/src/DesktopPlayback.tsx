import { DesktopPlaybackPlayer } from './DesktopPlaybackPlayer';
import { DesktopPlaybackQueue } from './DesktopPlaybackQueue';
import { DesktopPlaybackSourceForm } from './DesktopPlaybackSourceForm';
import { useDesktopLocalMedia } from './useDesktopLocalMedia';
import { useDesktopWatchHistoryRecording } from './useDesktopWatchHistoryRecording';
import { useDesktopPlaybackController } from './useDesktopPlaybackController';
import { useDesktopLocalSubtitleTrack } from './useDesktopLocalSubtitleTrack';
import type { PlaybackCommand, PlaybackCommandFields } from './desktop-playback-contracts';

export function DesktopPlayback({ roomId, role }: { roomId: string; role: string }) {
  const room = useDesktopPlaybackController({ roomId, role });
  const subtitleMediaKey = room.playback?.source.kind === 'url'
    ? `${room.playback.currentQueueItemId ?? ''}|${room.playback.source.url}`
    : null;
  const subtitles = useDesktopLocalSubtitleTrack(subtitleMediaKey);
  const media = useDesktopLocalMedia({
    playback: room.playback,
    getPlaybackSnapshot: room.getPlaybackSnapshot,
    getServerOffsetMs: room.getServerOffsetMs,
  });
  const playbackSourceUrl = room.playback?.source.kind === 'url' ? room.playback.source.url : null;
  useDesktopWatchHistoryRecording({
    videoRef: media.videoRef,
    enabled: media.localPlayerReady,
    sourceUrl: media.localPlayerReady ? playbackSourceUrl : null,
    title: media.localPlayerReady ? room.playback?.title ?? null : null,
  });

  async function sendRoomCommand(command: PlaybackCommand, fields: PlaybackCommandFields = {}) {
    const result = await room.sendCommand(command, fields);
    if (command === 'play' && result === 'failed') media.pauseLocalVideo();
    return result;
  }

  async function onSharedPlay() {
    if (media.localPlayerReady) media.playForSharedCommand();
    await sendRoomCommand('play');
  }

  async function onSharedPause() {
    media.pauseLocalVideo();
    const current = room.getPlaybackSnapshot();
    if (!current) return;
    const position = media.videoRef.current?.currentTime ?? room.getExpectedPositionSeconds() ?? current.positionMs / 1_000;
    const positionMs = Math.max(0, Math.min(604_800_000, Math.round(position * 1_000)));
    const persisted = await room.sendCommand('seek', { positionMs });
    if (persisted === 'success') await room.sendCommand('pause');
  }

  async function commitSeek() {
    if (!room.playback || room.seekDraft === null) return;
    const target = Math.max(0, Math.min(604_800_000, Math.round(room.seekDraft * 1_000)));
    if (media.localPlayerReady) media.seekLocalVideo(target / 1_000);
    await room.sendCommand('seek', { positionMs: target });
  }

  async function playNext() {
    const result = await room.playNext();
    if (result === 'failed') media.pauseLocalVideo();
  }

  const canPlayNext = Boolean(room.queue && room.playback && room.queue.items[room.queue.items.findIndex((item) => item.id === room.playback?.currentQueueItemId) + 1]);

  return (
    <article className="desktop-playback-card" aria-labelledby="desktop-playback-title">
      <header className="desktop-playback-heading">
        <div>
          <p className="eyebrow">Shared playback</p>
          <h2 id="desktop-playback-title">Watch together</h2>
          <p>Shared controls update this room. URL media loads on this device; desktop local-file playback is coming later.</p>
        </div>
        <div className={`desktop-playback-status is-${room.syncState}`} role="status" aria-live="polite">
          <span aria-hidden="true" />{room.syncState === 'loading' ? 'Connecting' : room.syncState === 'connected' ? 'Connected' : 'Reconnecting'}
        </div>
      </header>

      <DesktopPlaybackPlayer
        roomId={roomId}
        playback={room.playback}
        isOwner={room.isOwner}
        busy={room.busy}
        localPlayerReady={media.localPlayerReady}
        videoRef={media.videoRef}
        currentTime={media.currentTime}
        duration={media.duration}
        seekDraft={room.seekDraft}
        localVolume={media.localVolume}
        onLoadOnThisDevice={media.loadOnThisDevice}
        onLocalPlay={media.handleLocalPlay}
        onTimeUpdate={media.onTimeUpdate}
        onLoadedMetadata={media.onLoadedMetadata}
        onVideoError={media.onVideoError}
        onEnded={() => {
          if (room.playback && !room.playback.loop && room.isOwner && room.playback.currentQueueItemId) void playNext();
        }}
        onVolumeChange={media.setVolume}
        onSeekDraftChange={room.setSeekDraft}
        onCommitSeek={() => void commitSeek()}
        subtitles={subtitles}
      />

      {room.playback ? (
        <div className="desktop-playback-controls">
          {room.isOwner ? (
            <>
              <button className="primary-button" type="button" onClick={() => void (room.playback!.isPlaying ? onSharedPause() : onSharedPlay())} disabled={room.busy}>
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
            <p className="desktop-playback-member-note">The room owner controls shared playback. {room.playback.source.kind === 'local-file' ? 'Choose a matching local file; desktop local-file playback is coming later.' : 'You can load the URL and adjust volume on this device.'}</p>
          )}
        </div>
      ) : null}

      {room.actionError ? <p className="desktop-playback-error" role="alert">{room.actionError}</p> : null}

      {room.refreshError ? (
        <div className="desktop-playback-error-row" role="alert"><span>{room.refreshError}</span><button className="text-button" type="button" onClick={() => void room.refresh(true)}>Retry</button></div>
      ) : null}

      {room.isOwner ? (
        <DesktopPlaybackSourceForm
          busy={room.busy}
          queue={room.queue}
          sourceUrlInput={room.sourceUrlInput}
          titleInput={room.titleInput}
          onSourceUrlChange={room.setSourceUrlInput}
          onTitleChange={room.setTitleInput}
          onSubmit={room.submitSourceForm}
          onAddToQueue={room.addQueueFromInput}
        />
      ) : null}

      {room.queue ? (
        <DesktopPlaybackQueue
          queue={room.queue}
          playback={room.playback}
          isOwner={room.isOwner}
          busy={room.busy}
          canPlayNext={canPlayNext}
          onPlayNext={() => void playNext()}
          onRemoveItem={(itemId) => void room.removeQueueItem(itemId)}
        />
      ) : null}

      {media.localMessage ? <p className="desktop-playback-local-note" role="status" aria-live="polite">{media.localMessage}</p> : null}
      <p className="desktop-playback-sync-note">Playback syncs while this room is open and the desktop app is visible. Updates pause when the app is hidden.</p>
    </article>
  );
}
