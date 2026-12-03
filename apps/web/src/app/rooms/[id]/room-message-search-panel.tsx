'use client';

import styles from './room-message-search-panel.module.css';
import { MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH } from '../../../../../../packages/contracts/room-message-search';
import type { ChatMessage } from './room-chat-contracts';
import type { useRoomMessageSearch } from './use-room-message-search';

type SearchState = ReturnType<typeof useRoomMessageSearch>;

function messageDate(value: string): string {
  return new Intl.DateTimeFormat([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function SearchResult({ message }: { message: ChatMessage }) {
  return (
    <li className={styles.result}>
      <div className={styles.resultHeading}>
        <strong>{message.sender.displayName}</strong>
        <span>@{message.sender.username}</span>
        <time dateTime={message.createdAt}>{messageDate(message.createdAt)}</time>
        {message.editedAt ? <span className={styles.edited}>Edited</span> : null}
      </div>
      <p>{message.content}</p>
    </li>
  );
}

export function RoomMessageSearchPanel({ search }: { search: SearchState }) {
  const hasResults = search.messages.length > 0;
  const submitted = Boolean(search.query);

  return (
    <section className={styles.panel} aria-labelledby="room-message-search-title">
      <h4 id="room-message-search-title">Search room messages</h4>
      <form className={styles.form} onSubmit={search.submit} role="search">
        <label className="visually-hidden" htmlFor="room-message-search-query">Search messages</label>
        <input
          id="room-message-search-query"
          type="search"
          value={search.draft}
          onChange={(event) => search.setDraft(event.currentTarget.value)}
          maxLength={MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH}
          placeholder="Find a word or phrase…"
          autoComplete="off"
          disabled={search.disabled || search.searching}
        />
        <button className="button-secondary" type="submit" disabled={search.disabled || search.searching || !search.draft.trim()}>
          {search.searching ? 'Searching…' : 'Search'}
        </button>
        {submitted || search.draft ? (
          <button className="text-button" type="button" onClick={search.clear} disabled={search.disabled || search.searching || search.loadingOlder}>
            Clear
          </button>
        ) : null}
      </form>
      <p className={styles.hint}>Searches visible, undeleted messages in this room.</p>

      {search.error ? <p className={styles.error} role="alert">{search.error}</p> : null}
      {search.searching ? <p className={styles.status} role="status">Searching room history…</p> : null}
      {submitted && !search.searching && !hasResults && !search.error ? (
        <p className={styles.empty} role="status">No messages matched “{search.query}”.</p>
      ) : null}
      {hasResults ? (
        <>
          <p className={styles.status} role="status" aria-live="polite">
            {search.loadingOlder ? 'Loading older results…' : `Showing ${search.messages.length} result${search.messages.length === 1 ? '' : 's'} for “${search.query}”.`}
          </p>
          <ol className={styles.results} aria-label="Room message search results" aria-busy={search.searching || search.loadingOlder}>
            {search.messages.map((message) => <SearchResult key={message.id} message={message} />)}
          </ol>
          {search.nextCursor ? (
            <button className="button-secondary" type="button" onClick={search.loadOlder} disabled={search.disabled || search.searching || search.loadingOlder}>
              {search.loadingOlder ? 'Loading…' : 'Load older results'}
            </button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
