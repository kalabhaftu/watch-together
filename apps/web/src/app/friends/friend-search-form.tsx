'use client';

import { useState, type FormEvent } from 'react';
import { normalizeFriendSearchQuery } from '../../../../../packages/contracts/friends';
import { useFriendSearch } from './use-friend-search';
import { ProfileAvatar } from '../profile-photos/profile-avatar';
import styles from './friends-panel.module.css';

export function FriendSearchForm({
  disabled,
  sending,
  onAdd,
  onUnauthorized,
}: {
  disabled: boolean;
  sending: boolean;
  onAdd: (username: string) => Promise<boolean>;
  onUnauthorized: () => void;
}) {
  const [query, setQuery] = useState('');
  const [validationError, setValidationError] = useState('');
  const search = useFriendSearch(onUnauthorized);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const username = normalizeFriendSearchQuery(query);
    if (!username) {
      setValidationError('Enter an exact username with 3 to 24 letters, numbers, or underscores.');
      search.clear();
      return;
    }
    setValidationError('');
    await search.search(username);
  }

  async function add(username: string) {
    if (await onAdd(username)) {
      setQuery('');
      search.clear();
    }
  }

  function updateQuery(value: string) {
    setQuery(value);
    setValidationError('');
    search.clear();
  }

  const resultUser = search.user;

  return (
    <section className={styles.addForm} aria-labelledby="friend-search-title" aria-busy={search.state === 'searching'}>
      <h2 id="friend-search-title">Find people</h2>
      <p>Enter their exact username.</p>
      <form onSubmit={(event) => void submit(event)}>
        <label className={styles.searchLabel} htmlFor="friendSearchUsername">
          Username
        </label>
        <div className={styles.addControls}>
          <div className={styles.usernameField}>
            <span aria-hidden="true">@</span>
            <input
              id="friendSearchUsername"
              name="username"
              autoComplete="off"
              maxLength={25}
              value={query}
              onChange={(event) => updateQuery(event.currentTarget.value)}
              placeholder="username"
              aria-describedby="friend-username-hint"
              disabled={disabled || search.state === 'searching'}
            />
          </div>
          <button className="button-primary" type="submit" disabled={disabled || search.state === 'searching'}>
            {search.state === 'searching' ? 'Searching…' : 'Search'}
          </button>
        </div>
      </form>
      <span id="friend-username-hint" className={`field-hint ${styles.usernameHint}`}>
        Exact match · 3–24 lowercase letters, numbers, or underscores.
      </span>
      {validationError ? (
        <p className={styles.searchFeedback} role="alert">
          {validationError}
        </p>
      ) : null}
      {search.state === 'searching' ? (
        <p className={styles.searchFeedback} role="status">
          Searching usernames…
        </p>
      ) : null}
      {search.state === 'not-found' ? (
        <p className={styles.empty} role="status">
          No one to add. Check the username or your pending requests.
        </p>
      ) : null}
      {search.state === 'unavailable' ? (
        <p className={styles.searchFeedback} role="alert">
          {search.message}
        </p>
      ) : null}
      {resultUser ? (
        <ul className={styles.friendList} aria-label="Search result">
          <li className={styles.friendRow}>
            <ProfileAvatar
              userId={resultUser.id}
              initials={Array.from(resultUser.displayName.trim())[0]?.toUpperCase() ?? 'W'}
              className={styles.avatar}
            />
            <span className={styles.friendCopy}>
              <strong>{resultUser.displayName}</strong>
              <span>@{resultUser.username}</span>
            </span>
            <button
              className="button-primary"
              type="button"
              disabled={disabled || sending}
              aria-label={`Send a friend request to @${resultUser.username}`}
              onClick={() => void add(resultUser.username)}
            >
              {sending ? 'Sending…' : 'Send request'}
            </button>
          </li>
        </ul>
      ) : null}
    </section>
  );
}
