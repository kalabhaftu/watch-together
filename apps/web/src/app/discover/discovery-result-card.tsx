import type { DiscoveryItem } from '../../../../../packages/contracts/discovery';

function releaseLabel(value: string | null): string {
  if (!value) return 'Release date unknown';
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'Release date unknown';
}

export function DiscoveryResultCard({ item, selected, onSelect }: {
  item: DiscoveryItem;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <article className={`discovery-card${selected ? ' is-selected' : ''}`}>
      <button className="discovery-card-select" type="button" onClick={onSelect} aria-pressed={selected}>
        <span className="discovery-poster-wrap">
          {item.posterUrl
            ? <img className="discovery-poster" src={item.posterUrl} alt={`${item.title} poster`} loading="lazy" />
            : <span className="discovery-poster-fallback" aria-label="Poster unavailable">No poster</span>}
          {item.rating !== null ? <span className="discovery-rating">★ {item.rating.toFixed(1)}</span> : null}
        </span>
        <span className="discovery-card-copy">
          <span className="discovery-card-title">{item.title}</span>
          <span className="discovery-card-meta">{item.mediaType === 'movie' ? 'Movie' : 'TV'} · {releaseLabel(item.releaseDate)}</span>
          <span className="discovery-card-overview">{item.overview || 'No description is available.'}</span>
          <span className="discovery-card-action">View details <span aria-hidden="true">↗</span></span>
        </span>
      </button>
    </article>
  );
}
