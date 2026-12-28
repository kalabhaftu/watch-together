'use client';

import styles from './direct-message-search-panel.module.css';
import { MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH } from '../../../../../packages/contracts/direct-message-search';
import type { DirectMessage } from '../../../../../packages/contracts/direct-messages';
import { formatDirectMessageTime } from './direct-message-format';
import type { useDirectMessageSearch } from './use-direct-message-search';

type SearchState = ReturnType<typeof useDirectMessageSearch>;

const resultCountPluralRules = new Intl.PluralRules();

function searchResultSummary(count: number, query: string): string {
  return resultCountPluralRules.select(count) === 'one'
    ? `Showing 1 result for “${query}”.`
    : `Showing ${count} results for “${query}”.`;
}

function SearchResult({ message, peerId }: { message: DirectMessage; peerId: string }) {
  return (
    <li className={styles.result}>
      <div className={styles.resultHeading}>
        <strong>{message.sender.userId === peerId ? message.sender.displayName : 'You'}</strong>
        {message.sender.userId === peerId ? <span>@{message.sender.username}</span> : null}
        <time dateTime={message.createdAt}>{formatDirectMessageTime(message.createdAt)}</time>
        {message.editedAt ? <span className={styles.edited}>Edited</span> : null}
      </div>
      <p>{message.content}</p>
    </li>
  );
}

export function DirectMessageSearchPanel({ search, peerId }: { search: SearchState; peerId: string }) {
  const hasResults = search.messages.length > 0;
  const submitted = Boolean(search.query);

  return (
    <section className={styles.panel} aria-labelledby="direct-message-search-title">
      <h3 id="direct-message-search-title">Search this conversation</h3>
      <form className={styles.form} onSubmit={search.submit} role="search">
        <label className="visually-hidden" htmlFor="direct-message-search-query">
          Search direct messages
        </label>
        <input
          id="direct-message-search-query"
          className={styles.input}
          type="search"
          value={search.draft}
          onChange={(event) => search.setDraft(event.currentTarget.value)}
          maxLength={MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH}
          placeholder="movie night"
          autoComplete="off"
          disabled={search.disabled || search.searching}
        />
        <button
          className="button-secondary"
          type="submit"
          disabled={search.disabled || search.searching || !search.draft.trim()}
        >
          {search.searching ? 'Searching…' : 'Search'}
        </button>
        {submitted || search.draft ? (
          <button
            className="text-action"
            type="button"
            onClick={search.clear}
            disabled={search.disabled || search.searching || search.loadingOlder}
          >
            Clear
          </button>
        ) : null}
      </form>
      {search.error ? (
        <p className={styles.error} role="alert">
          {search.error}
        </p>
      ) : null}
      {search.searching ? (
        <p className={styles.status} role="status">
          Searching conversation history…
        </p>
      ) : null}
      {submitted && !search.searching && !hasResults && !search.error ? (
        <p className={styles.empty} role="status">
          No messages matched “{search.query}”.
        </p>
      ) : null}
      {hasResults ? (
        <>
          <p className={styles.status} role="status" aria-live="polite">
            {search.loadingOlder
              ? 'Loading older results…'
              : searchResultSummary(search.messages.length, search.query)}
          </p>
          <ol
            className={styles.results}
            aria-label="Direct message search results"
            aria-busy={search.searching || search.loadingOlder}
          >
            {search.messages.map((message) => (
              <SearchResult key={message.id} message={message} peerId={peerId} />
            ))}
          </ol>
          {search.nextCursor ? (
            <button
              className="button-secondary"
              type="button"
              onClick={search.loadOlder}
              disabled={search.disabled || search.searching || search.loadingOlder}
            >
              {search.loadingOlder ? 'Loading…' : 'Load older results'}
            </button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
