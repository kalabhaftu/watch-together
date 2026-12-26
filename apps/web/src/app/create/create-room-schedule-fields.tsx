'use client';

export function CreateRoomScheduleFields({
  enabled, setEnabled, title, setTitle, time, setTime, disabled, roomCreated, error,
}: {
  enabled: boolean;
  setEnabled(value: boolean): void;
  title: string;
  setTitle(value: string): void;
  time: string;
  setTime(value: string): void;
  disabled: boolean;
  roomCreated: boolean;
  error: string;
}) {
  return (
    <fieldset className="form-field" disabled={disabled}>
      <legend>Screening</legend>
      {!roomCreated && (
        <label>
          <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.currentTarget.checked)} />
          {' '}Schedule a screening
        </label>
      )}
      {enabled && <>
        <div className="form-field">
          <label htmlFor="create-screening-title">Screening title</label>
          <input id="create-screening-title" value={title} onChange={(event) => setTitle(event.currentTarget.value)}
            maxLength={240} required />
        </div>
        <div className="form-field">
          <label htmlFor="create-screening-time">Start time in your local time zone</label>
          <input id="create-screening-time" type="datetime-local" value={time}
            onChange={(event) => setTime(event.currentTarget.value)} required />
        </div>
      </>}
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
    </fieldset>
  );
}
