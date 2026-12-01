'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  readInviteFromResponse,
  readRoomDetails,
  readRoomPresence,
  type RoomDetails,
  type RoomInvite,
} from '../../room-contracts';
import { roomRequest, RoomRequestError } from '../../room-request';
import { PlaybackPanel } from './playback-panel';
import { ChatPanel } from './chat-panel';
import { WatchlistPanel } from './watchlist-panel';
import { RoomTargetedInvitationPanel } from '../room-targeted-invitation-panel';
import { RoomMetadataPanel } from './room-metadata-panel';

type State = 'loading' | 'ready' | 'signed-out' | 'unavailable';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function formatDate(value: string) {
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function safeInvitePath(value: string): string | null {
  try {
    const link = new URL(value, window.location.origin);
    if (link.origin !== window.location.origin || link.pathname !== '/join' || link.search) return null;
    if (!/^#invite=[A-Za-z0-9_-]{43}$/.test(link.hash)) return null;
    return `${link.pathname}${link.hash}`;
  } catch {
    return null;
  }
}

export function RoomDetailView({ roomId }: { roomId: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>('loading');
  const [details, setDetails] = useState<RoomDetails | null>(null);
  const [invite, setInvite] = useState<RoomInvite | null>(null);
  const [expiryMinutes, setExpiryMinutes] = useState('1440');
  const [maxUses, setMaxUses] = useState('10');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [memberPresence, setMemberPresence] = useState<Record<string, 'online' | 'offline'>>({});
  const [memberStatusText, setMemberStatusText] = useState<Record<string, string>>({});
  const [hiddenPresenceMembers, setHiddenPresenceMembers] = useState<Set<string>>(new Set());
  const [presenceState, setPresenceState] = useState<'loading' | 'ready' | 'unavailable'>('loading');

  const loadRoom = useCallback(async () => {
    if (!UUID_PATTERN.test(roomId)) {
      setState('unavailable');
      setMessage('This room link is invalid.');
      return;
    }
    setState('loading');
    setMessage('');
    try {
      const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}`, 'GET');
      const room = readRoomDetails(result);
      if (!room) throw new RoomRequestError('The room service returned an unexpected response.', 502);
      setDetails(room);
      setState('ready');
    } catch (error) {
      setDetails(null);
      if (error instanceof RoomRequestError && error.status === 401) {
        setState('signed-out');
        return;
      }
      setState('unavailable');
      setMessage(error instanceof RoomRequestError ? error.message : 'Could not load this room.');
    }
  }, [roomId]);

  useEffect(() => { void loadRoom(); }, [loadRoom]);

  useEffect(() => {
    if (state !== 'ready' || !details || !UUID_PATTERN.test(roomId)) return;
    let disposed = false;
    let inFlight = false;
    const refresh = async () => {
      if (disposed || inFlight || document.visibilityState !== 'visible') return;
      inFlight = true;
      try {
        const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/presence`, 'GET');
        const members = readRoomPresence(result);
        if (!members) throw new RoomRequestError('Presence returned an unexpected response.', 502);
        if (!disposed) {
          setMemberPresence(Object.fromEntries(members.map((member) => [member.id, member.presence.status])));
          setMemberStatusText(Object.fromEntries(members.filter((member) => member.statusText).map((member) => [member.id, member.statusText!] as const)));
          const visibleIds = new Set(members.map((member) => member.id));
          setHiddenPresenceMembers(new Set(details.members.filter((member) => !visibleIds.has(member.userId)).map((member) => member.userId)));
          setPresenceState('ready');
        }
      } catch {
        if (!disposed) setPresenceState((current) => current === 'ready' ? current : 'unavailable');
      } finally {
        inFlight = false;
      }
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') void refresh(); };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [details, roomId, state]);

  async function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setInvite(null);
    setCopied(false);
    try {
      const body: Record<string, string | number> = { expiresInMinutes: Number(expiryMinutes) };
      body.maxUses = Number(maxUses);
      const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/invites`, 'POST', body);
      const created = readInviteFromResponse(result);
      if (!created || !safeInvitePath(created.inviteUrl)) {
        throw new RoomRequestError('The room service returned an unexpected invitation.', 502);
      }
      setInvite({ ...created, inviteUrl: safeInvitePath(created.inviteUrl)! });
    } catch (error) {
      setMessage(error instanceof RoomRequestError ? error.message : 'Could not create an invitation. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(new URL(invite.inviteUrl, window.location.origin).toString());
      setCopied(true);
      setMessage('Invitation link copied.');
    } catch {
      setCopied(false);
      setMessage('Copy is unavailable in this browser. Select and copy the invitation link below.');
    }
  }

  async function leaveRoom() {
    setBusy(true);
    setMessage('');
    try {
      await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/leave`, 'POST');
      router.replace('/rooms');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof RoomRequestError ? error.message : 'Could not leave this room. Try again.');
      setBusy(false);
    }
  }

  if (state === 'loading') return <p className="auth-status" role="status" aria-live="polite">Loading room…</p>;
  if (state === 'signed-out') {
    return (
      <div className="auth-result">
        <h2>Sign in to view this room</h2>
        <p>Room details are private. After signing in, open the invitation again if you are not a member yet.</p>
        <Link className="button-primary auth-action-link" href={`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`}>Sign in</Link>
      </div>
    );
  }
  if (state === 'unavailable' || !details) {
    return (
      <div className="auth-result" role="status">
        <h2>Room unavailable</h2>
        <p>{message}</p>
        <button className="button-secondary" type="button" onClick={() => void loadRoom()}>Try again</button>
        <Link href="/rooms">Back to rooms</Link>
      </div>
    );
  }

  const canInvite = details.room.role.toLowerCase() === 'owner';
  return (
    <div className="room-detail">
      <div className="room-detail-heading">
        <div className="room-avatar room-avatar-large" aria-hidden="true">{Array.from(details.room.name)[0]?.toUpperCase() ?? 'W'}</div>
        <div>
          <h2>{details.room.name}</h2>
          <p>{details.room.memberCount} {details.room.memberCount === 1 ? 'member' : 'members'} · You are {details.room.role}</p>
        </div>
      </div>

      <RoomMetadataPanel
        room={details.room}
        canEdit={details.room.role === 'owner'}
        onUpdated={(room) => setDetails((current) => current ? { ...current, room } : current)}
      />
      <PlaybackPanel roomId={details.room.id} role={details.room.role} />
      <WatchlistPanel key={details.room.id} roomId={details.room.id} role={details.room.role} members={details.members} />
      <ChatPanel key={details.room.id} roomId={details.room.id} />

      <section className="room-members" aria-labelledby="members-title">
        <div className="room-section-heading">
          <div>
            <h3 id="members-title">Members</h3>
            <p>{presenceState === 'ready' ? 'Room presence updates every 30 seconds.' : presenceState === 'unavailable' ? 'Live presence is unavailable right now.' : 'Checking who is here.'}</p>
          </div>
          <span className="member-count">{details.members.length} / {details.room.memberCount}</span>
        </div>
        <ul className="member-list">
          {details.members.map((member) => (
            <li key={member.userId}>
              <span className="member-avatar" aria-hidden="true">{Array.from(member.displayName)[0]?.toUpperCase() ?? 'W'}</span>
              <span className="member-copy">
                <strong>{member.displayName}</strong>
                <span>@{member.username}</span>
                {memberStatusText[member.userId] ? <span className="custom-status-text">{memberStatusText[member.userId]}</span> : null}
              </span>
              <span className="member-role">{member.role}</span>
              <span className={`room-member-presence ${memberPresence[member.userId] === 'online' ? 'friend-presence-online' : memberPresence[member.userId] === 'offline' ? 'friend-presence-offline' : ''}`}>
                <span className="badge-dot" aria-hidden="true" />
                {hiddenPresenceMembers.has(member.userId) ? 'Hidden' : memberPresence[member.userId] === 'online' ? 'Here' : memberPresence[member.userId] === 'offline' ? 'Away' : presenceState === 'unavailable' ? 'Unknown' : 'Checking'}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="room-invite-section" aria-labelledby="invite-title">
        <h3 id="invite-title">Invite people</h3>
        {canInvite ? (
          <form className="room-invite-form" onSubmit={createInvite}>
            <div className="invite-options">
              <div className="form-field">
                <label htmlFor="inviteExpiry">Link expires</label>
                <select id="inviteExpiry" value={expiryMinutes} onChange={(event) => setExpiryMinutes(event.currentTarget.value)}>
                  <option value="60">In 1 hour</option>
                  <option value="1440">In 1 day</option>
                  <option value="10080">In 7 days</option>
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="inviteUses">Maximum uses</label>
                <select id="inviteUses" value={maxUses} onChange={(event) => setMaxUses(event.currentTarget.value)}>
                  <option value="1">1 use</option>
                  <option value="5">5 uses</option>
                  <option value="10">10 uses</option>
                  <option value="50">Up to 50 uses</option>
                </select>
              </div>
            </div>
            <button className="button-primary" type="submit" disabled={busy}>
              {busy ? 'Creating link…' : 'Create invitation link'}
            </button>
          </form>
        ) : (
          <p className="fine-print">Only the room owner can create invitations.</p>
        )}
        {invite ? (
          <div className="invite-result" role="status" aria-live="polite">
            <p>Invitation expires {formatDate(invite.expiresAt)} · {invite.maxUses === null ? 'no use limit' : `${invite.maxUses} ${invite.maxUses === 1 ? 'use' : 'uses'}`}</p>
            <label htmlFor="inviteLink">Private invitation link</label>
            <input id="inviteLink" readOnly value={new URL(invite.inviteUrl, window.location.origin).toString()} onFocus={(event) => event.currentTarget.select()} />
            <button className="button-secondary" type="button" onClick={() => void copyInvite()}>{copied ? 'Copied' : 'Copy link'}</button>
          </div>
        ) : null}
      </section>

      {canInvite ? <RoomTargetedInvitationPanel roomId={details.room.id} members={details.members} /> : null}

      <div className="room-capability-note" role="status">
        <span className="note-marker" aria-hidden="true" />
        <span>Media loads directly in each member’s browser from the shared URL.</span>
      </div>
      {message ? <p className="form-message" role="status">{message}</p> : null}
      <div className="room-actions">
        <Link className="button-secondary" href="/rooms">All rooms</Link>
        {details.room.role === 'owner' ? (
          <span className="fine-print">Owners cannot leave until transfer or room deletion is available.</span>
        ) : (
          <button className="room-leave-button" type="button" onClick={() => void leaveRoom()} disabled={busy}>Leave room</button>
        )}
      </div>
    </div>
  );
}
