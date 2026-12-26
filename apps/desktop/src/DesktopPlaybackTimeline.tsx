type DesktopPlaybackTimelineProps = {
  canControlPlayback: boolean;
  busy: boolean;
  currentTime: number;
  duration: number;
  seekDraft: number | null;
  onSeekDraftChange(value: number): void;
  onCommitSeek(): void;
};

function timeLabel(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export function DesktopPlaybackTimeline({
  canControlPlayback,
  busy,
  currentTime,
  duration,
  seekDraft,
  onSeekDraftChange,
  onCommitSeek,
}: DesktopPlaybackTimelineProps) {
  const timelineValue = seekDraft ?? currentTime;
  return (
    <div className="desktop-playback-timeline">
      <span>{timeLabel(timelineValue)}</span>
      {canControlPlayback ? (
        <>
          <input aria-label="Shared playback position" type="range" min="0" max={Math.floor(duration)} step="1" value={Math.min(timelineValue, duration)} onChange={(event) => onSeekDraftChange(Number(event.currentTarget.value))} disabled={busy} />
          {seekDraft !== null ? <button className="text-button" type="button" onClick={onCommitSeek} disabled={busy}>Seek room</button> : null}
        </>
      ) : <progress max={duration} value={Math.min(currentTime, duration)} aria-label="Shared playback progress" />}
      <span>{timeLabel(duration)}</span>
    </div>
  );
}
