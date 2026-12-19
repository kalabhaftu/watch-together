import type { FormEventHandler } from 'react';
import type { QueueState } from './desktop-playback-contracts';

type DesktopPlaybackSourceFormProps = {
  busy: boolean;
  queue: QueueState | null;
  sourceUrlInput: string;
  titleInput: string;
  onSourceUrlChange(value: string): void;
  onTitleChange(value: string): void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onAddToQueue(): void;
};

export function DesktopPlaybackSourceForm({
  busy,
  queue,
  sourceUrlInput,
  titleInput,
  onSourceUrlChange,
  onTitleChange,
  onSubmit,
  onAddToQueue,
}: DesktopPlaybackSourceFormProps) {
  return (
    <form className="desktop-playback-source-form" onSubmit={onSubmit}>
      <div><p className="eyebrow">Share a source</p><h3>Load media in the room</h3><p>Direct media links and recognized YouTube videos use each member’s local player. The API stores links but does not fetch media.</p></div>
      <label>HTTPS media or supported YouTube URL<input type="url" maxLength={2_048} required value={sourceUrlInput} onChange={(event) => onSourceUrlChange(event.currentTarget.value)} placeholder="https://example.com/video.mp4" autoComplete="off" /></label>
      <label>Title <span>(optional)</span><input maxLength={120} value={titleInput} onChange={(event) => onTitleChange(event.currentTarget.value)} placeholder="A title for everyone" /></label>
      <div className="desktop-playback-source-actions">
        <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Load for room'}</button>
        <button className="secondary-button" type="button" disabled={busy || !queue || queue.items.length >= 100} onClick={onAddToQueue}>Add to queue</button>
      </div>
    </form>
  );
}
