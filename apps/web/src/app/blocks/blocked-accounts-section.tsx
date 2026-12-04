'use client';

import type { BlockedUser } from './blocks-client';
import { ProfileAvatar } from '../profile-photos/profile-avatar';

type BlockedAccountsSectionProps = {
  users: BlockedUser[];
  loaded: boolean;
  error: string;
  busy: boolean;
  unblockingUserId: string | null;
  onRefresh(): void;
  onUnblock(userId: string, username: string): void;
};

export function BlockedAccountsSection({
  users,
  loaded,
  error,
  busy,
  unblockingUserId,
  onRefresh,
  onUnblock,
}: BlockedAccountsSectionProps) {
  return (
    <section className="friend-section" aria-labelledby="blocked-users-title">
      <div className="friend-section-heading">
        <div><h2 id="blocked-users-title">Blocked users</h2><p>Blocked accounts cannot message or connect with you. Shared room access is handled separately.</p></div>
        <button className="text-action" type="button" onClick={onRefresh} disabled={busy}>Refresh</button>
      </div>
      {error ? (
        <div className="friend-empty" role="status">
          <p>{error}</p>
          <button className="text-action" type="button" onClick={onRefresh}>Try again</button>
        </div>
      ) : !loaded ? (
        <p className="friend-empty" role="status">Loading blocked users…</p>
      ) : users.length ? (
        <ul className="friend-list">
          {users.map((blocked) => (
            <li className="friend-row" key={blocked.userId}>
              <ProfileAvatar userId={blocked.userId} initials={Array.from(blocked.displayName.trim())[0]?.toUpperCase() ?? 'W'} className="friend-avatar" />
              <span className="friend-copy"><strong>{blocked.displayName}</strong><span>@{blocked.username}</span></span>
              <button className="friend-row-action" type="button" onClick={() => onUnblock(blocked.userId, blocked.username)} disabled={busy}>
                {unblockingUserId === blocked.userId ? 'Unblocking…' : 'Unblock'}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="friend-empty">You have not blocked anyone.</p>}
    </section>
  );
}
