import { DesktopPersonalWatchlistAddForm } from './DesktopPersonalWatchlistAddForm';
import { DesktopPersonalWatchlistItems } from './DesktopPersonalWatchlistItems';
import { PERSONAL_WATCHLIST_LIMIT } from './desktop-personal-watchlist-contracts';
import { useDesktopPersonalWatchlist } from './useDesktopPersonalWatchlist';

export function DesktopPersonalWatchlist() {
  const watchlist = useDesktopPersonalWatchlist();

  return (
    <article className="desktop-watchlist-card" aria-labelledby="desktop-personal-watchlist-title">
      <header className="desktop-watchlist-heading">
        <div>
          <p className="eyebrow">Your private collection</p>
          <h2 id="desktop-personal-watchlist-title">Personal watchlist <span>{watchlist.items.length}/{PERSONAL_WATCHLIST_LIMIT}</span></h2>
        </div>
        {watchlist.state === 'ready' ? (
          <button className="text-button" type="button" onClick={() => void watchlist.loadItems()} disabled={watchlist.refreshing || watchlist.busyAction !== null}>
            {watchlist.refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        ) : null}
      </header>
      <p className="desktop-watchlist-description">Your saved links are private to your account. Copying or opening a link does not load it in this app; each action is explicit.</p>

      {watchlist.state === 'loading' ? <p className="desktop-watchlist-empty" role="status">Loading your watchlist…</p> : null}
      {watchlist.state === 'signed-out' ? (
        <p className="desktop-watchlist-error" role="status">{watchlist.error || 'Your sign-in has expired. Sign out from Account and sign back in.'}</p>
      ) : null}
      {watchlist.state === 'unavailable' ? (
        <div>
          <p className="desktop-watchlist-error" role="status">{watchlist.error || 'Your personal watchlist is unavailable.'}</p>
          <button className="secondary-button" type="button" onClick={() => void watchlist.loadItems(true)} disabled={watchlist.refreshing}>Try again</button>
        </div>
      ) : null}

      {watchlist.state === 'ready' ? (
        <>
          {watchlist.items.length === 0 ? (
            <p className="desktop-watchlist-empty">Your watchlist is empty. Add a link to keep it for later.</p>
          ) : (
            <>
              <div className="desktop-watchlist-filter">
                <label htmlFor="desktop-watchlist-search">
                  Search by title or hostname
                  <input
                    id="desktop-watchlist-search"
                    type="search"
                    maxLength={120}
                    value={watchlist.searchQuery}
                    onChange={(event) => watchlist.setSearchQuery(event.currentTarget.value)}
                    placeholder="Title or hostname"
                    autoComplete="off"
                    aria-describedby="desktop-watchlist-search-count"
                  />
                </label>
                {watchlist.searchQuery && watchlist.filteredItems.length > 0 ? (
                  <button className="text-button" type="button" onClick={() => watchlist.setSearchQuery('')}>Clear</button>
                ) : null}
                <p id="desktop-watchlist-search-count" className="desktop-watchlist-search-count" aria-live="polite">
                  Showing {watchlist.filteredItems.length} of {watchlist.items.length}
                </p>
              </div>
              {watchlist.filteredItems.length === 0 ? (
                <div className="desktop-watchlist-empty desktop-watchlist-no-results" role="status">
                  <p>No saved links match “{watchlist.searchQuery.trim()}”.</p>
                  <button className="text-button" type="button" onClick={() => watchlist.setSearchQuery('')}>Clear search</button>
                </div>
              ) : (
                <DesktopPersonalWatchlistItems
                  items={watchlist.filteredItems}
                  busyAction={watchlist.busyAction}
                  onOpen={(item) => void watchlist.openSource(item)}
                  onCopy={(item) => void watchlist.copySource(item)}
                  onRemove={(item) => void watchlist.removeItem(item)}
                />
              )}
            </>
          )}

          <DesktopPersonalWatchlistAddForm
            sourceUrl={watchlist.sourceUrl}
            title={watchlist.title}
            itemCount={watchlist.items.length}
            busyAction={watchlist.busyAction}
            onSourceUrlChange={watchlist.setSourceUrl}
            onTitleChange={watchlist.setTitle}
            onSubmit={(event) => void watchlist.addItem(event)}
          />
        </>
      ) : null}

      {watchlist.error && watchlist.state === 'ready' ? <p className="desktop-watchlist-error" role="alert">{watchlist.error}</p> : null}
      {watchlist.feedback ? <p className="desktop-watchlist-feedback" role="status" aria-live="polite">{watchlist.feedback}</p> : null}
      <p className="desktop-watchlist-note">Source links remain at their original host. Codec support and access depend on the source and device. Protected content keeps its platform restrictions.</p>
    </article>
  );
}
