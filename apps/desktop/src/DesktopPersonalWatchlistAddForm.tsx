import type { FormEvent } from 'react';
import { PERSONAL_WATCHLIST_LIMIT } from './desktop-personal-watchlist-contracts';

export function DesktopPersonalWatchlistAddForm({
  sourceUrl,
  title,
  itemCount,
  busyAction,
  onSourceUrlChange,
  onTitleChange,
  onSubmit,
}: {
  sourceUrl: string;
  title: string;
  itemCount: number;
  busyAction: string | null;
  onSourceUrlChange(value: string): void;
  onTitleChange(value: string): void;
  onSubmit(event: FormEvent<HTMLFormElement>): void;
}) {
  const disabled = busyAction !== null || itemCount >= PERSONAL_WATCHLIST_LIMIT;

  return (
    <form className="desktop-watchlist-form" onSubmit={onSubmit}>
      <label>HTTPS media URL<input type="url" maxLength={2_048} required value={sourceUrl} onChange={(event) => onSourceUrlChange(event.currentTarget.value)} placeholder="https://example.com/video.mp4" autoComplete="off" disabled={disabled} /></label>
      <label>Title <span>(optional)</span><input maxLength={240} value={title} onChange={(event) => onTitleChange(event.currentTarget.value)} placeholder="A title for later" autoComplete="off" disabled={disabled} /></label>
      <button className="primary-button" type="submit" disabled={disabled}>{busyAction === 'add' ? 'Adding…' : 'Add to watchlist'}</button>
    </form>
  );
}
