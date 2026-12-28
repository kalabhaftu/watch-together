'use client';
import { ThemeSelect } from '../ui/theme-select';


import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { friendsRequest, readFriendBook, type Friend } from '../friends/friends-client';
import {
  RoomInvitationRequestError,
  sendRoomInvitation,
} from './room-targeted-invitations-client';
import type { RoomMember } from '../room-contracts';
import { useAutoDismiss } from './[id]/use-auto-dismiss';

type FriendState = 'loading' | 'ready' | 'unavailable';

export function RoomTargetedInvitationPanel({ roomId, members }: {
  roomId: string;
  members: RoomMember[];
}) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [friendState, setFriendState] = useState<FriendState>('loading');
  const [recipientId, setRecipientId] = useState('');
  const [sentIds, setSentIds] = useState<Set<string>>(() => new Set());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoDismiss(friendState === 'ready' ? error : null, () => setError(''), 8_000);
  useAutoDismiss(notice, () => setNotice(''), 8_000);

  const loadFriends = useCallback(async () => {
    setFriendState('loading');
    setError('');
    try {
      const result = await friendsRequest('/api/friends', 'GET');
      const book = readFriendBook(result);
      if (!book) throw new Error('The friends service returned an unexpected response.');
      setFriends(book.friends);
      setFriendState('ready');
    } catch (cause) {
      setFriendState('unavailable');
      setError(cause instanceof Error ? cause.message : 'Could not load your friends.');
    }
  }, []);

  useEffect(() => { void loadFriends(); }, [loadFriends]);

  const currentMemberIds = useMemo(() => new Set(members.map((member) => member.userId)), [members]);
  const availableFriends = friends.filter((friend) => !currentMemberIds.has(friend.id) && !sentIds.has(friend.id));

  async function inviteFriend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!recipientId) {
      setError('Choose a friend to invite.');
      return;
    }
    const recipient = availableFriends.find((friend) => friend.id === recipientId);
    if (!recipient) {
      setError('Choose a friend who is not already in this room.');
      return;
    }
    setSending(true);
    setError('');
    setNotice('');
    try {
      const invitation = await sendRoomInvitation(roomId, recipient.id);
      setSentIds((current) => new Set(current).add(recipient.id));
      setRecipientId('');
      setNotice(`Invitation sent to ${recipient.displayName} for ${invitation.roomName}.`);
    } catch (cause) {
      setError(cause instanceof RoomInvitationRequestError ? cause.message : 'Could not send this room invitation. Try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="room-targeted-invitation" aria-labelledby="targeted-invitation-title">
      <div>
        <h3 id="targeted-invitation-title">Invite a friend directly</h3>
        <p>Send a private room invitation to one of your friends. They can accept or decline from their rooms page.</p>
      </div>
      {friendState === 'loading' ? <p className="room-invitation-state" role="status">Loading friends…</p> : null}
      {friendState === 'unavailable' ? (
        <div className="room-invitation-state" role="status">
          <p>{error || 'Your friends are unavailable.'}</p>
          <button className="text-button" type="button" onClick={() => void loadFriends()}>Try again</button>
        </div>
      ) : null}
      {friendState === 'ready' ? availableFriends.length === 0 ? (
        <p className="room-invitation-empty">There are no friends available to invite right now.</p>
      ) : (
        <form className="room-targeted-invitation-form" onSubmit={inviteFriend}>
          <label htmlFor="room-invitation-recipient">Friend</label>
          <ThemeSelect id="room-invitation-recipient" value={recipientId} onChange={(event) => setRecipientId(event.currentTarget.value)} disabled={sending} required>
            <option value="">Choose a friend</option>
            {availableFriends.map((friend) => (
              <option key={friend.id} value={friend.id}>{friend.displayName} (@{friend.username})</option>
            ))}
          </ThemeSelect>
          <button className="button-secondary" type="submit" disabled={sending || !recipientId}>
            {sending ? 'Sending invitation…' : 'Send room invitation'}
          </button>
        </form>
      ) : null}
      {error && friendState === 'ready' ? <p className="room-invitation-message is-error" role="alert">{error}</p> : null}
      <p className="room-invitation-message" role="status" aria-live="polite">{notice}</p>
    </section>
  );
}
