import { useState, type FormEvent } from 'react';
import type { CreateScreeningRequest } from '../../../packages/contracts/scheduled-screenings';
import { desktopScreeningScheduleInput } from './desktop-screening-schedule-input';
import type { ScreeningCreateCheck, ScreeningCreateOutcome } from './useDesktopRoomScreenings';

export function DesktopRoomScreeningCreateForm({ disabled, onCreate, onCheck }: {
  disabled: boolean;
  onCreate(input: CreateScreeningRequest): Promise<ScreeningCreateOutcome>;
  onCheck(input: CreateScreeningRequest): Promise<ScreeningCreateCheck>;
}) {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState<CreateScreeningRequest | null>(null);
  const [checkedMissing, setCheckedMissing] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || uncertain) return;
    const input = desktopScreeningScheduleInput(title, time);
    if (!input) {
      setError('Enter a title and a future local time within 90 days.');
      return;
    }
    setError('');
    const outcome = await onCreate(input);
    if (outcome === 'created') {
      setTitle('');
      setTime('');
    } else if (outcome === 'uncertain') {
      setUncertain(input);
      setCheckedMissing(false);
    }
  }

  async function checkSchedule() {
    if (!uncertain || disabled) return;
    const result = await onCheck(uncertain);
    if (result === 'found') {
      setUncertain(null);
      setCheckedMissing(false);
      setTitle('');
      setTime('');
    } else {
      setCheckedMissing(result === 'missing');
    }
  }

  return (
    <form className="room-settings-form" onSubmit={(event) => void submit(event)} noValidate>
      <h3>Schedule a screening</h3>
      <label className="field-label" htmlFor="desktop-screening-title">Title</label>
      <input id="desktop-screening-title" value={title} onChange={(event) => setTitle(event.currentTarget.value)}
        maxLength={240} required disabled={disabled || !!uncertain} />
      <label className="field-label" htmlFor="desktop-screening-time">Start time in your local time zone</label>
      <input id="desktop-screening-time" type="datetime-local" value={time}
        onChange={(event) => setTime(event.currentTarget.value)} required disabled={disabled || !!uncertain} />
      {uncertain ? (
        <div role="status">
          <p>The screening request could not be confirmed. Check the schedule before retrying.</p>
          {checkedMissing ? <p>No matching screening was found. The original request may still be processing.</p> : null}
          <button className="secondary-button" type="button" disabled={disabled} onClick={() => void checkSchedule()}>Check schedule</button>
          {checkedMissing ? <button className="text-button" type="button" disabled={disabled}
            onClick={() => { setUncertain(null); setCheckedMissing(false); }}>Allow retry</button> : null}
        </div>
      ) : <button className="secondary-button" type="submit" disabled={disabled}>Create screening</button>}
      {error && <p className="room-settings-feedback room-settings-feedback-error" role="alert">{error}</p>}
    </form>
  );
}
