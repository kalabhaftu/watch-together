'use client';

import { ThemeDateTimeInput } from '../ui/theme-date-time-input';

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
          <ThemeDateTimeInput id="create-screening-time" value={time} onChange={setTime} required />
        </div>
      </>}
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
    </fieldset>
  );
}
