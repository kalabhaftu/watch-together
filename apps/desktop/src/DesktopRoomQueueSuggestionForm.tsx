import { useState, type FormEvent } from 'react';
import {
  readCreateRoomQueueSuggestionRequest,
  type CreateRoomQueueSuggestionRequest,
} from '../../../packages/contracts/room-queue-suggestions';

export function DesktopRoomQueueSuggestionForm({ disabled, onCreate }: {
  disabled: boolean;
  onCreate(input: CreateRoomQueueSuggestionRequest): Promise<boolean>;
}) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const input = readCreateRoomQueueSuggestionRequest({
      sourceUrl: url.trim(),
      ...(title.trim() ? { title: title.trim() } : {}),
    }, import.meta.env.DEV);
    if (!input) {
      setError('Enter a valid HTTPS video link and an optional title of up to 120 characters.');
      return;
    }
    setError('');
    if (await onCreate(input)) {
      setUrl('');
      setTitle('');
    }
  }

  return (
    <form className="desktop-playback-source-form" onSubmit={(event) => void submit(event)}>
      <h4>Suggest a video</h4>
      <label>Video link<input type="url" value={url} maxLength={2_048} required disabled={disabled}
        onChange={(event) => setUrl(event.currentTarget.value)} placeholder="https://example.com/video.mp4" /></label>
      <label>Title <span>(optional)</span><input value={title} maxLength={240} disabled={disabled}
        onChange={(event) => setTitle(event.currentTarget.value)} /></label>
      <button className="secondary-button" type="submit" disabled={disabled}>Add suggestion</button>
      {error ? <p className="desktop-playback-error" role="alert">{error}</p> : null}
    </form>
  );
}
