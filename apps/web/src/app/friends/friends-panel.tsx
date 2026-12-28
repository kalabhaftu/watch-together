'use client';

import { UserGroupIcon, UserAdd01Icon, SecurityCheckIcon } from '@hugeicons/core-free-icons';
import { useState } from 'react';
import { SectionSwitcher } from '../ui/section-switcher';
import Link from 'next/link';
import { BlockedAccountsSection } from '../blocks/blocked-accounts-section';
import { confirmBlock } from '../blocks/confirm-block';
import { useBlockedAccounts } from '../blocks/use-blocked-accounts';
import { useToast } from '../ui/toast-provider';
import { FriendSearchForm } from './friend-search-form';
import { FriendRequestsSection } from './friend-requests-section';
import { FriendsDirectory } from './friends-directory';
import { RecentParticipantsSection } from './recent-participants-section';
import styles from './friends-panel.module.css';
import { useFriendsBook } from './use-friends-book';

export function FriendsPanel({ showRequests = false }: { showRequests?: boolean }) {
  const friends = useFriendsBook();
  const [recentRevision, setRecentRevision] = useState(0);
  const showToast = useToast();
  const {
    users: blockedUsers,
    loaded: blocksLoaded,
    error: blocksError,
    mutatingUserId: unblockingUserId,
    loadBlockedUsers,
    blockAccount,
    unblockAccount,
  } = useBlockedAccounts({ enabled: friends.state === 'ready', onSignedOut: friends.markSignedOut });

  async function blockUser(userId: string, targetUsername: string) {
    if (!await confirmBlock(targetUsername)) return;
    await friends.runExclusive(`block:${userId}`, async () => {
      const result = await blockAccount(userId);
      if (!result.ok) {
        friends.setMessage(result.message);
        return;
      }
      friends.removeUserFromBook(userId);
      setRecentRevision((value) => value + 1);
      showToast({
        kind: 'success',
        title: `Blocked @${targetUsername}`,
        description: 'Friend links and pending requests were removed. Shared room access may still be available.',
      });
      void Promise.all([friends.loadFriends(false, true), loadBlockedUsers(true)]);
    });
  }

  async function unblockUser(userId: string, targetUsername: string) {
    await friends.runExclusive(`unblock:${userId}`, async () => {
      const result = await unblockAccount(userId);
      if (!result.ok) {
        friends.setMessage(result.message);
        return;
      }
      showToast({
        kind: 'success',
        title: `Unblocked @${targetUsername}`,
        description: 'This does not send a friend request.',
      });
    });
  }

  if (friends.state === 'loading') {
    return (
      <p className="auth-status" role="status" aria-live="polite">
        Loading your friends…
      </p>
    );
  }
  if (friends.state === 'signed-out') {
    return (
      <div className="auth-result">
        <h2>Find friends</h2>
        <p>Sign in to see your friends and requests.</p>
        <Link
          className="button-primary auth-action-link"
          href={`/login?next=${encodeURIComponent(showRequests ? '/friends?section=requests' : '/friends')}`}
        >
          Sign in
        </Link>
      </div>
    );
  }
  if (friends.state === 'unavailable' || !friends.data) {
    return (
      <div className="auth-result" role="status">
        <h2>Friends are unavailable</h2>
        <p>{friends.error}</p>
        <button className="button-secondary" type="button" onClick={() => void friends.loadFriends()}>
          Try again
        </button>
      </div>
    );
  }

  const book = friends.data;
  const busy = friends.busy !== null;

  return (
    <div className={styles.panel}>
      <FriendSearchForm
        disabled={busy}
        sending={friends.busy === 'add'}
        onAdd={friends.sendRequest}
        onUnauthorized={friends.markSignedOut}
      />
      <SectionSwitcher
        key={showRequests ? 'requests' : 'friends'}
        initialSection={showRequests ? 'requests' : undefined}
        label="People"
        sections={[
          {
            label: 'Friends',
            icon: UserGroupIcon,
            content: (
              <FriendsDirectory
                friends={book.friends}
                busy={busy}
                onRefresh={() => {
                  void friends.loadFriends(false);
                }}
                onRemove={(friend) => {
                  void friends.removeFriend(friend);
                }}
                onBlock={(friend) => {
                  void blockUser(friend.id, friend.username);
                }}
              />
            ),
          },
          {
            id: 'requests',
            label: 'Requests (' + book.incomingRequests.length + ')',
            icon: UserAdd01Icon,
            content: (
              <FriendRequestsSection
                incomingRequests={book.incomingRequests}
                outgoingRequests={book.outgoingRequests}
                busy={busy}
                onAccept={(request) => {
                  void friends.acceptRequest(request);
                }}
                onDecline={(request) => {
                  void friends.declineRequest(request);
                }}
                onCancel={(request) => {
                  void friends.cancelRequest(request);
                }}
                onBlock={(request) => {
                  void blockUser(request.user.id, request.user.username);
                }}
              />
            ),
          },
          {
            id: 'recent',
            label: 'Recent',
            icon: UserGroupIcon,
            content: (
              <RecentParticipantsSection key={recentRevision} book={book} busy={busy}
                onRequest={friends.sendRequest} onSignedOut={friends.markSignedOut} />
            ),
          },
          {
            label: 'Blocked',
            icon: SecurityCheckIcon,
            content: (
              <BlockedAccountsSection
                users={blockedUsers}
                loaded={blocksLoaded}
                error={blocksError}
                busy={busy}
                unblockingUserId={unblockingUserId}
                onRefresh={() => void loadBlockedUsers()}
                onUnblock={(userId, targetUsername) => {
                  void unblockUser(userId, targetUsername);
                }}
              />
            ),
          },
        ]}
      />
      <p className={styles.feedback} role="status" aria-live="polite">
        {friends.message || friends.error}
      </p>
    </div>
  );
}
