import type { DiscoveryItem } from '../../../packages/contracts/discovery';

type DesktopDiscoveryResultsProps = {
  mode: 'trending' | 'search';
  window: 'day' | 'week';
  query: string;
  listState: 'loading' | 'ready' | 'disabled' | 'error';
  listError: string;
  listNeedsSignIn: boolean;
  items: DiscoveryItem[];
  selected: DiscoveryItem | null;
  page: number;
  totalPages: number;
  onSelect(item: DiscoveryItem): void;
  onSetPage(page: number): void;
  onRetry(): void;
};

function releaseYear(value: string | null): string | null {
  return value ? value.slice(0, 4) : null;
}

function resultLabel(item: DiscoveryItem): string {
  const year = releaseYear(item.releaseDate);
  const mediaType = item.mediaType === 'movie' ? 'Movie' : 'TV show';
  return `${item.title}${year ? `, ${year}` : ''}, ${mediaType}`;
}

function DiscoveryCard({ item, selected, onSelect }: {
  item: DiscoveryItem;
  selected: boolean;
  onSelect(): void;
}) {
  const year = releaseYear(item.releaseDate);
  const label = resultLabel(item);
  return (
    <li>
      <button
        className={`desktop-discovery-result${selected ? ' is-selected' : ''}`}
        type="button"
        aria-pressed={selected}
        aria-label={`${selected ? 'Selected: ' : ''}${label}`}
        onClick={onSelect}
      >
        <span className="desktop-discovery-poster" aria-hidden="true">
          {item.posterUrl ? (
            <img src={item.posterUrl} alt="" loading="lazy" decoding="async" />
          ) : (
            <span className="desktop-discovery-poster-placeholder">No poster</span>
          )}
        </span>
        <span className="desktop-discovery-result-copy">
          <strong>{item.title}</strong>
          <small>{[year, item.mediaType === 'movie' ? 'Movie' : 'TV show'].filter(Boolean).join(' · ')}</small>
        </span>
        {item.rating !== null ? <span className="desktop-discovery-rating" aria-label={`TMDB rating ${item.rating.toFixed(1)} out of 10`}>{item.rating.toFixed(1)}</span> : null}
      </button>
    </li>
  );
}

export function DesktopDiscoveryResults({
  mode,
  window,
  query,
  listState,
  listError,
  listNeedsSignIn,
  items,
  selected,
  page,
  totalPages,
  onSelect,
  onSetPage,
  onRetry,
}: DesktopDiscoveryResultsProps) {
  const heading = mode === 'trending' ? `Trending this ${window}` : `Search results for “${query}”`;

  return (
    <section className="desktop-discovery-results-panel" aria-labelledby="desktop-discovery-results-title" aria-busy={listState === 'loading'}>
      <header className="desktop-discovery-results-heading">
        <div>
          <p className="eyebrow">Catalog</p>
          <h2 id="desktop-discovery-results-title">{heading}</h2>
        </div>
        {listState === 'ready' && totalPages > 0 ? <span className="desktop-discovery-page-label">Page {page} of {totalPages}</span> : null}
      </header>

      {listState === 'loading' ? <p className="desktop-discovery-state" role="status">Loading catalog…</p> : null}
      {listState === 'disabled' ? (
        <div className="desktop-discovery-state-card" role="status">
          <h3>Discovery is unavailable</h3>
          <p>The metadata provider is not configured or is temporarily unavailable. Rooms, watchlists, and playback remain available.</p>
        </div>
      ) : null}
      {listState === 'error' ? (
        <div className="desktop-discovery-state-card" role="alert">
          <p>{listError || 'The catalog could not be loaded.'}</p>
          {listNeedsSignIn ? <p>Sign out from Account, then sign back in to refresh your session.</p> : null}
          <button className="secondary-button" type="button" onClick={onRetry}>Try again</button>
        </div>
      ) : null}
      {listState === 'ready' && items.length === 0 ? (
        <p className="desktop-discovery-state">{mode === 'search' ? 'No matching titles were found.' : 'No trending titles are available right now.'}</p>
      ) : null}
      {listState === 'ready' && items.length > 0 ? (
        <ul className="desktop-discovery-results-grid" aria-label="Catalog results">
          {items.map((item) => (
            <DiscoveryCard
              key={`${item.mediaType}:${item.id}`}
              item={item}
              selected={selected?.mediaType === item.mediaType && selected.id === item.id}
              onSelect={() => onSelect(item)}
            />
          ))}
        </ul>
      ) : null}
      {listState === 'ready' && totalPages > 1 ? (
        <nav className="desktop-discovery-pagination" aria-label="Catalog pages">
          <button className="secondary-button" type="button" onClick={() => onSetPage(page - 1)} disabled={page <= 1}>Previous</button>
          <span>Page {page} of {totalPages}</span>
          <button className="secondary-button" type="button" onClick={() => onSetPage(page + 1)} disabled={page >= totalPages}>Next</button>
        </nav>
      ) : null}
    </section>
  );
}
