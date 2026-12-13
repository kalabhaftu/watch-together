import { useEffect, useState } from 'react';
import {
  MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH,
} from '../../../packages/contracts/room-message-search';
import type { RoomMessage } from '../../../packages/contracts/room-messages';
import { formatDesktopRoomChatTime } from './desktop-room-message-utils';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';
import type { useDesktopRoomMessageSearch } from './useDesktopRoomMessageSearch';
import './styles/room-message-search.css';

type SearchState = ReturnType<typeof useDesktopRoomMessageSearch>;

function RoomMessageSearchResult({ message, accountId }: { message: RoomMessage; accountId: string }) {
  return (
    <li className="desktop-room-search-result">
      <div className="desktop-room-search-result-meta">
        <DesktopProfileAvatar viewerId={accountId} targetId={message.sender.userId} initials={Array.from(message.sender.displayName.trim())[0]?.toUpperCase() ?? 'W'} />
        <strong>{message.sender.displayName}</strong>
        <span>@{message.sender.username}</span>
        <time dateTime={message.createdAt}>{formatDesktopRoomChatTime(message.createdAt)}</time>
        {message.editedAt ? <span className="desktop-room-search-edited">Edited</span> : null}
      </div>
      <p>{message.content}</p>
    </li>
  );
}

export function DesktopRoomMessageSearch({ search, roomId, accountId }: {
  search: SearchState;
  roomId: string;
  accountId: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = `desktop-room-message-search-${roomId}`;
  const inputId = `${panelId}-query`;

  useEffect(() => {
    setOpen(false);
    search.clear();
  }, [roomId, search.disabled, search.clear]);

  function toggle() {
    if (open) {
      search.clear();
      setOpen(false);
    } else {
      setOpen(true);
    }
  }

  return (
    <section className="desktop-room-search" aria-labelledby={`${panelId}-title`}>
      <h3 id={`${panelId}-title`} className="sr-only">Room message search</h3>
      <button
        className="text-button desktop-room-search-toggle"
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        disabled={search.disabled}
        onClick={toggle}
      >
        {open ? 'Close search' : 'Search room messages'}
      </button>
      {open ? (
        <div id={panelId}>
          <form className="desktop-room-search-form" onSubmit={search.submit} role="search">
            <label className="sr-only" htmlFor={inputId}>Search room messages</label>
            <input
              id={inputId}
              type="search"
              value={search.draft}
              onChange={(event) => search.setDraft(event.currentTarget.value)}
              maxLength={MAX_ROOM_MESSAGE_SEARCH_QUERY_LENGTH * 2}
              placeholder="Find a word or phrase…"
              autoComplete="off"
              autoFocus
              disabled={search.disabled || search.searching}
            />
            <button className="secondary-button" type="submit" disabled={search.disabled || search.searching || !search.draft.trim()}>
              {search.searching ? 'Searching…' : 'Search'}
            </button>
            {search.query || search.draft ? (
              <button className="text-button" type="button" onClick={search.clear} disabled={search.searching || search.loadingOlder}>Clear</button>
            ) : null}
          </form>
          <p className="desktop-room-search-hint">Search checks current room-visible messages and excludes deleted messages.</p>
          {search.error ? <p className="desktop-room-search-error" role="alert">{search.error}</p> : null}
          {search.searching ? <p className="desktop-room-search-status" role="status">Searching room history…</p> : null}
          {search.query && !search.searching && search.messages.length === 0 && !search.error ? (
            <p className="desktop-room-search-status" role="status">No messages matched “{search.query}”.</p>
          ) : null}
          {search.messages.length > 0 ? (
            <>
              <p className="desktop-room-search-status" role="status" aria-live="polite">
                {search.loadingOlder ? 'Loading older results…' : `Showing ${search.messages.length} result${search.messages.length === 1 ? '' : 's'} for “${search.query}”.`}
              </p>
              <ol className="desktop-room-search-results" aria-label="Room message search results" aria-busy={search.searching || search.loadingOlder}>
                {search.messages.map((message) => <RoomMessageSearchResult key={message.id} message={message} accountId={accountId} />)}
              </ol>
              {search.nextCursor ? (
                <button className="secondary-button" type="button" onClick={search.loadOlder} disabled={search.disabled || search.searching || search.loadingOlder}>
                  {search.loadingOlder ? 'Loading…' : 'Load older results'}
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
