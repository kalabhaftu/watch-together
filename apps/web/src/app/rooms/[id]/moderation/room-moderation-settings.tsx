'use client';

import { useEffect, useRef, useState } from 'react';
import type { RoomModerators } from '../../../../../../../packages/contracts/room-moderators';
import { getRoomModerators, updateRoomModerator } from '../room-moderators-client';
import { banRoomMember } from '../room-bans-client';
import { removeRoomMember } from '../room-members-client';
import { RoomModerationMessages } from './room-moderation-messages';
import styles from './room-moderation-settings.module.css';

type Action = { userId: string; kind: 'remove' | 'ban' };

export function RoomModerationSettings({ roomId }: { roomId: string }) {
  const [data, setData] = useState<RoomModerators | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [confirmation, setConfirmation] = useState<Action | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const running = useRef(false);

  useEffect(() => {
    let active = true;
    setData(null);
    setMessage('');
    setFailed(false);
    void getRoomModerators(roomId).then((value) => { if (active) setData(value); }).catch((error: unknown) => {
      if (active) { setFailed(true); setMessage(error instanceof Error ? error.message : 'Could not load room moderation. Try again.'); }
    });
    return () => { active = false; };
  }, [roomId, attempt]);

  async function mutate(action: () => Promise<RoomModerators | void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      const result = await action();
      setData(result ?? await getRoomModerators(roomId));
      setConfirmation(null);
      setMessage('Room moderation updated.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Could not update room moderation. Try again.');
      setConfirmation(null);
      setData(null);
    } finally { running.current = false; setBusy(false); }
  }

  if (!data) return (
    <div>
      <p role={failed ? 'alert' : 'status'}>{message || 'Loading room moderation…'}</p>
      {failed ? <button className="button-secondary" type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button> : null}
    </div>
  );
  if (!data.canManage && !data.isModerator) return <p>Only room owners and moderators can use these controls.</p>;

  return (
    <div className={styles.settings}>
      <p>Moderators can remove or ban ordinary members and delete their messages. Only the owner can assign moderators.</p>
      {data.members.length ? (
        <ul className={styles.members}>
          {data.members.map((member) => (
            <li key={member.userId}>
              <div><strong>{member.displayName}</strong> · @{member.username}{member.isModerator ? ' · Moderator' : ''}</div>
              <div className={styles.actions}>
                {data.canManage ? (
                  <button className="button-secondary" type="button" disabled={busy}
                    onClick={() => void mutate(() => updateRoomModerator(roomId, member.userId, !member.isModerator))}>
                    {member.isModerator ? 'Revoke moderator' : 'Make moderator'}
                  </button>
                ) : null}
                {(data.canManage || !member.isModerator) ? (['remove', 'ban'] as const).map((kind) => (
                  <button className="button-secondary" type="button" key={kind} disabled={busy}
                    onClick={() => setConfirmation({ userId: member.userId, kind })}>{kind === 'remove' ? 'Remove' : 'Ban'}</button>
                )) : null}
              </div>
              {confirmation?.userId === member.userId ? (
                <div className={styles.actions}>
                  <span>{confirmation.kind === 'ban' ? `Ban @${member.username}?` : `Remove @${member.username} from the room?`}</span>
                  <button className="button-primary" type="button" disabled={busy} onClick={() => {
                    const action = confirmation.kind === 'ban' ? banRoomMember : removeRoomMember;
                    void mutate(() => action(roomId, member.userId));
                  }}>{confirmation.kind === 'ban' ? 'Ban member' : 'Remove member'}</button>
                  <button className="button-secondary" type="button" disabled={busy} onClick={() => setConfirmation(null)}>Cancel</button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : <p>No other room members.</p>}
      {message ? <p role={failed ? 'alert' : 'status'}>{message}</p> : null}
      <RoomModerationMessages roomId={roomId} access={data} />
    </div>
  );
}
