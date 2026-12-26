'use client';

import { useState, type FormEvent } from 'react';
import {
  readCreateRoomQueueSuggestionRequest,
  type CreateRoomQueueSuggestionRequest,
} from '../../../../../../../packages/contracts/room-queue-suggestions';
import styles from './room-queue-suggestions.module.css';

export function QueueSuggestionForm({ disabled, onCreate }: {
  disabled: boolean;
  onCreate: (input: CreateRoomQueueSuggestionRequest) => Promise<boolean>;
}) {
  const [sourceUrl, setSourceUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const input = readCreateRoomQueueSuggestionRequest({
      sourceUrl: sourceUrl.trim(),
      ...(title.trim() ? { title: title.trim() } : {}),
    }, process.env.NODE_ENV === 'development');
    if (!input) {
      setError('Enter a valid HTTPS video link and, optionally, a title of up to 120 characters.');
      return;
    }
    setError('');
    if (await onCreate(input)) {
      setSourceUrl('');
      setTitle('');
    }
  }

  return (
    <section className={styles.formSection} aria-labelledby="suggest-video-title">
      <h3 id="suggest-video-title">Suggest a video</h3>
      <form className={styles.form} noValidate onSubmit={(event) => void submit(event)}>
        <div className="form-field">
          <label htmlFor="suggest-video-url">Video link</label>
          <input id="suggest-video-url" type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.currentTarget.value)}
            required maxLength={2048} disabled={disabled} />
        </div>
        <div className="form-field">
          <label htmlFor="suggest-video-name">Title (optional)</label>
          <input id="suggest-video-name" value={title} onChange={(event) => setTitle(event.currentTarget.value)}
            maxLength={240} disabled={disabled} />
        </div>
        <button className="button-primary" type="submit" disabled={disabled}>Add suggestion</button>
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      </form>
    </section>
  );
}
