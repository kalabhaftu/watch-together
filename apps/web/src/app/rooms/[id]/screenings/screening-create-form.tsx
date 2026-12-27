'use client';

import { useState, type FormEvent } from 'react';
import { ThemeDateTimeInput } from '../../../ui/theme-date-time-input';
import {
  readCreateScreeningRequest,
  type CreateScreeningRequest,
} from '../../../../../../../packages/contracts/scheduled-screenings';
import styles from './room-screenings.module.css';

const MAX_FUTURE_MS = 90 * 24 * 60 * 60 * 1000;

function localDateTime(value: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

function screeningInput(title: string, localTime: string): CreateScreeningRequest | null {
  const date = new Date(localTime);
  const now = Date.now();
  if (!Number.isFinite(date.getTime()) || localDateTime(date) !== localTime ||
      date.getTime() <= now || date.getTime() > now + MAX_FUTURE_MS) return null;
  return readCreateScreeningRequest({ title, startsAt: date.toISOString() });
}

export function ScreeningCreateForm({ onCreate, disabled }: {
  onCreate: (input: CreateScreeningRequest) => Promise<boolean>;
  disabled: boolean;
}) {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const input = screeningInput(title, time);
    if (!input) {
      setError('Enter a title and a future local time within 90 days.');
      return;
    }
    setError('');
    if (await onCreate(input)) {
      setTitle('');
      setTime('');
    }
  }

  return (
    <section className={styles.create} aria-labelledby="screening-create-title">
      <h3 id="screening-create-title">Schedule a screening</h3>
      <form className={styles.form} onSubmit={(event) => void submit(event)} noValidate>
        <div className="form-field">
          <label htmlFor="screening-title">Title</label>
          <input id="screening-title" value={title} onChange={(event) => setTitle(event.currentTarget.value)}
            maxLength={240} required disabled={disabled} />
        </div>
        <div className="form-field">
          <label htmlFor="screening-time">Start time in your local time zone</label>
          <ThemeDateTimeInput id="screening-time" value={time} onChange={setTime} required disabled={disabled} />
        </div>
        <button className="button-primary" type="submit" disabled={disabled}>Create screening</button>
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      </form>
    </section>
  );
}
