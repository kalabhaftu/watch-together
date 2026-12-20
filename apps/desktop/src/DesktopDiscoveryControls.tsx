import type { FormEvent } from 'react';
import type { DiscoveryFilter } from '../../../packages/contracts/discovery';

type DesktopDiscoveryControlsProps = {
  draft: string;
  filter: DiscoveryFilter;
  mode: 'trending' | 'search';
  window: 'day' | 'week';
  listState: 'loading' | 'ready' | 'disabled' | 'error';
  onDraftChange(value: string): void;
  onFilterChange(value: DiscoveryFilter): void;
  onSubmitSearch(): void;
  onOpenTrending(value: 'day' | 'week'): void;
  onRefresh(): void;
};

export function DesktopDiscoveryControls({
  draft,
  filter,
  mode,
  window,
  listState,
  onDraftChange,
  onFilterChange,
  onSubmitSearch,
  onOpenTrending,
  onRefresh,
}: DesktopDiscoveryControlsProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmitSearch();
  }

  return (
    <section className="desktop-discovery-controls" aria-labelledby="desktop-discovery-controls-title">
      <header className="desktop-discovery-controls-heading">
        <div>
          <p className="eyebrow">Optional movie and TV discovery</p>
          <h2 id="desktop-discovery-controls-title">Explore the catalog</h2>
          <p>Find a title and save its catalog page to a watchlist. Catalog pages are metadata only and cannot be played here.</p>
        </div>
        <button className="secondary-button" type="button" onClick={onRefresh} disabled={listState === 'loading'}>
          {listState === 'loading' ? 'Loading…' : 'Refresh'}
        </button>
      </header>

      <form className="desktop-discovery-search" onSubmit={handleSubmit}>
        <label className="desktop-discovery-query" htmlFor="desktop-discovery-query">
          Search titles
          <input
            id="desktop-discovery-query"
            type="search"
            maxLength={120}
            value={draft}
            onChange={(event) => onDraftChange(event.currentTarget.value)}
            placeholder="Movies and TV shows"
            autoComplete="off"
          />
        </label>
        <label className="desktop-discovery-filter" htmlFor="desktop-discovery-filter">
          Type
          <select
            id="desktop-discovery-filter"
            value={filter}
            onChange={(event) => onFilterChange(event.currentTarget.value as DiscoveryFilter)}
          >
            <option value="all">Movies and TV</option>
            <option value="movie">Movies</option>
            <option value="tv">TV shows</option>
          </select>
        </label>
        <button className="primary-button" type="submit">Search</button>
      </form>

      <div className="desktop-discovery-trending" role="group" aria-label="Trending period">
        <span>Trending</span>
        <button
          className="secondary-button"
          type="button"
          aria-pressed={mode === 'trending' && window === 'week'}
          onClick={() => onOpenTrending('week')}
        >This week</button>
        <button
          className="secondary-button"
          type="button"
          aria-pressed={mode === 'trending' && window === 'day'}
          onClick={() => onOpenTrending('day')}
        >Today</button>
      </div>
    </section>
  );
}
