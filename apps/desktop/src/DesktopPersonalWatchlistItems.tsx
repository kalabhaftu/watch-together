import type { PersonalWatchlistItem } from './desktop-personal-watchlist-contracts';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowUpRight01Icon, Copy01Icon, Delete02Icon, Bookmark01Icon } from '@hugeicons/core-free-icons';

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
          <span className="desktop-watchlist-item-mark" aria-hidden="true"><HugeiconsIcon icon={Bookmark01Icon} size={20} /></span>
          <span className="desktop-watchlist-copy">
            <strong>{item.title}</strong>
            <small>{hostLabel(item.sourceUrl)} · Added {addedLabel(item.addedAt)}</small>
          </span>
          <button className="desktop-list-icon-action" type="button" onClick={() => onOpen(item)} disabled={busyAction !== null} title="Open source" aria-label={`Open ${item.title} in your default browser`}><HugeiconsIcon icon={ArrowUpRight01Icon} size={19} aria-hidden /></button>
          <button className="desktop-list-icon-action" type="button" onClick={() => onCopy(item)} disabled={busyAction !== null} title="Copy source" aria-label={`Copy source URL for ${item.title}`}><HugeiconsIcon icon={Copy01Icon} size={19} aria-hidden /></button>
          <button className="desktop-list-icon-action" type="button" onClick={() => onRemove(item)} disabled={busyAction !== null} title="Remove from watchlist" aria-label={`Remove ${item.title} from your personal watchlist`}>
            {busyAction === `remove:${item.id}` ? '…' : <HugeiconsIcon icon={Delete02Icon} size={19} aria-hidden />}
          </button>
        </li>
      ))}
    </ol>
  );
}
