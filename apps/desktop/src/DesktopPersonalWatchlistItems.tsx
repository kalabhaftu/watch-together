import type { PersonalWatchlistItem } from './desktop-personal-watchlist-contracts';

function hostLabel(sourceUrl: string): string {
  try { return new URL(sourceUrl).hostname; }
  catch { return 'Saved source'; }
}

function addedLabel(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Added recently';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export function DesktopPersonalWatchlistItems({
  items,
  busyAction,
  onOpen,
  onCopy,
  onRemove,
}: {
  items: PersonalWatchlistItem[];
  busyAction: string | null;
  onOpen(item: PersonalWatchlistItem): void;
  onCopy(item: PersonalWatchlistItem): void;
  onRemove(item: PersonalWatchlistItem): void;
}) {
  return (
    <ol className="desktop-watchlist-list">
      {items.map((item) => (
        <li key={item.id}>
          <span className="desktop-watchlist-copy">
            <strong>{item.title}</strong>
            <small>{hostLabel(item.sourceUrl)} · Added {addedLabel(item.addedAt)}</small>
          </span>
          <button className="secondary-button desktop-watchlist-action" type="button" onClick={() => onOpen(item)} disabled={busyAction !== null} aria-label={`Open ${item.title} in your default browser`}>Open</button>
          <button className="secondary-button desktop-watchlist-action" type="button" onClick={() => onCopy(item)} disabled={busyAction !== null} aria-label={`Copy source URL for ${item.title}`}>Copy source</button>
          <button className="text-button desktop-watchlist-action" type="button" onClick={() => onRemove(item)} disabled={busyAction !== null} aria-label={`Remove ${item.title} from your personal watchlist`}>
            {busyAction === `remove:${item.id}` ? 'Removing…' : 'Remove'}
          </button>
        </li>
      ))}
    </ol>
  );
}
