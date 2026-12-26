import { useEffect, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon, Search01Icon } from '@hugeicons/core-free-icons';
import {
  MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH,
} from '../../../packages/contracts/direct-message-search';
import type { DirectMessage } from '../../../packages/contracts/direct-messages';
import { formatDirectMessageTime } from './desktop-direct-message-utils';
import { DesktopProfileAvatar } from './DesktopProfileAvatar';
import type { useDesktopDirectMessageSearch } from './useDesktopDirectMessageSearch';
import './styles/direct-message-search.css';

type SearchState = ReturnType<typeof useDesktopDirectMessageSearch>;

function DirectMessageSearchResult({ message, peerId, accountId }: { message: DirectMessage; peerId: string; accountId: string }) {
  const fromPeer = message.sender.userId.toLowerCase() === peerId.toLowerCase();
  return (
    <li className="desktop-dm-search-result">
      <div className="desktop-dm-search-result-meta">
        <DesktopProfileAvatar viewerId={accountId} targetId={message.sender.userId} initials={Array.from(message.sender.displayName.trim())[0]?.toUpperCase() ?? 'W'} />
        <strong>{fromPeer ? message.sender.displayName : 'You'}</strong>
        {fromPeer ? <span>@{message.sender.username}</span> : null}
        <time dateTime={message.createdAt}>{formatDirectMessageTime(message.createdAt)}</time>
        {message.editedAt ? <span className="desktop-dm-edited">Edited</span> : null}
      </div>
      <p>{message.content}</p>
    </li>
  );
}

export function DesktopDirectMessageSearch({ search, peerId, accountId }: {
  search: SearchState;
  peerId: string;
  accountId: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (search.disabled) setOpen(false);
  }, [search.disabled]);

  function toggle() {
    if (open) {
      search.clear();
      setOpen(false);
    } else {
      setOpen(true);
    }
  }

  return (
    <section className="desktop-dm-search">
      <button
        className="desktop-dm-icon-button desktop-dm-search-toggle"
        type="button"
        aria-expanded={open}
        aria-controls="desktop-dm-search-panel"
        disabled={search.disabled}
        onClick={toggle}
        aria-label={open ? 'Close search' : 'Search conversation'}
        title={open ? 'Close search' : 'Search conversation'}
      >
        <HugeiconsIcon icon={open ? Cancel01Icon : Search01Icon} size={19} aria-hidden />
      </button>
      {open ? (
        <div id="desktop-dm-search-panel">
          <form className="desktop-dm-search-form" onSubmit={search.submit} role="search">
            <label className="sr-only" htmlFor="desktop-dm-search-query">Search direct messages</label>
            <input
              id="desktop-dm-search-query"
              type="search"
              value={search.draft}
              onChange={(event) => search.setDraft(event.currentTarget.value)}
              maxLength={MAX_DIRECT_MESSAGE_SEARCH_QUERY_LENGTH * 2}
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
          <p className="desktop-dm-search-hint">Only messages available in this conversation are searched.</p>
          {search.error ? <p className="desktop-dm-search-error" role="alert">{search.error}</p> : null}
          {search.searching ? <p className="desktop-dm-search-status" role="status">Searching conversation history…</p> : null}
          {search.query && !search.searching && search.messages.length === 0 && !search.error ? (
            <p className="desktop-dm-search-status" role="status">No messages matched “{search.query}”.</p>
          ) : null}
          {search.messages.length > 0 ? (
            <>
              <p className="desktop-dm-search-status" role="status" aria-live="polite">
                {search.loadingOlder ? 'Loading older results…' : `Showing ${search.messages.length} result${search.messages.length === 1 ? '' : 's'} for “${search.query}”.`}
              </p>
              <ol className="desktop-dm-search-results" aria-label="Direct message search results" aria-busy={search.searching || search.loadingOlder}>
                {search.messages.map((message) => (
                  <DirectMessageSearchResult key={message.id} message={message} peerId={peerId} accountId={accountId} />
                ))}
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
