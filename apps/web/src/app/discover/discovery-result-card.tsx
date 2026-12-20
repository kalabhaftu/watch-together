import { StarIcon, Film01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { DiscoveryItem } from '../../../../../packages/contracts/discovery';

function releaseLabel(value: string | null): string {
  if (!value) return 'Release date unknown';
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
    : 'Release date unknown';
}

export function DiscoveryResultCard({
  item,
  selected,
  onSelect,
}: {
  item: DiscoveryItem;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <article className={`discovery-card${selected ? ' is-selected' : ''}`}>
      <button className="discovery-card-select" type="button" onClick={onSelect} aria-haspopup="dialog">
        <span className="discovery-poster-wrap">
          {item.posterUrl ? (
            <img
              className="discovery-poster"
              src={item.posterUrl}
              alt=""
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
              loading="lazy"
            />
          ) : (
            <span className="discovery-poster-fallback" aria-label="Poster unavailable">
              <HugeiconsIcon icon={Film01Icon} size={32} aria-hidden />
            </span>
          )}
          {item.rating !== null ? (
            <span className="discovery-rating">
              <HugeiconsIcon icon={StarIcon} size={13} aria-hidden /> {item.rating.toFixed(1)}
            </span>
          ) : null}
        </span>
        <span className="discovery-card-copy">
          <span className="discovery-card-title">{item.title}</span>
          <span className="discovery-card-meta">
            {item.mediaType === 'movie' ? 'Movie' : 'TV'} · {releaseLabel(item.releaseDate)}
          </span>
        </span>
      </button>
    </article>
  );
}
