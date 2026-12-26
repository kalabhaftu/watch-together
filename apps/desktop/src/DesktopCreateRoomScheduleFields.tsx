export function DesktopCreateRoomScheduleFields({ enabled, onEnabledChange, title, onTitleChange, time, onTimeChange, disabled, roomCreated }: {
  enabled: boolean;
  onEnabledChange(value: boolean): void;
  title: string;
  onTitleChange(value: string): void;
  time: string;
  onTimeChange(value: string): void;
  disabled: boolean;
  roomCreated: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend>Screening</legend>
      {!roomCreated && <label className="field-label">
        <input type="checkbox" checked={enabled} onChange={(event) => onEnabledChange(event.currentTarget.checked)} /> Schedule a screening
      </label>}
      {enabled && <>
        <label className="field-label" htmlFor="desktop-create-screening-title">Screening title</label>
        <input id="desktop-create-screening-title" value={title} onChange={(event) => onTitleChange(event.currentTarget.value)}
          maxLength={240} required />
        <label className="field-label" htmlFor="desktop-create-screening-time">Start time in your local time zone</label>
        <input id="desktop-create-screening-time" type="datetime-local" value={time}
          onChange={(event) => onTimeChange(event.currentTarget.value)} required />
      </>}
    </fieldset>
  );
}
