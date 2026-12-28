'use client';

import { useEffect, useState } from 'react';
import type { RoomJoinPermissions } from '../../../../../../../packages/contracts/room-join-permissions';
import { getRoomJoinPermissions, updateRoomJoinPermissions } from '../room-join-permissions-client';
import styles from './room-join-settings.module.css';

export function RoomJoinSettings({ roomId }: { roomId: string }) {
  const [permissions, setPermissions] = useState<RoomJoinPermissions | null>(null);
  const [friendsOnly, setFriendsOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPermissions(null);
    setMessage('');
    setFailed(false);
    void getRoomJoinPermissions(roomId).then((value) => {
      if (!active) return;
      setPermissions(value);
      setFriendsOnly(value.friendsOnly);
    }).catch((error: unknown) => {
      if (!active) return;
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Could not load room join settings. Try again.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [roomId, attempt]);

  async function save() {
    if (!permissions?.canManage || saving || friendsOnly === permissions.friendsOnly) return;
    setSaving(true);
    setMessage('');
    setFailed(false);
    try {
      const updated = await updateRoomJoinPermissions(roomId, friendsOnly);
      setPermissions(updated);
      setFriendsOnly(updated.friendsOnly);
      setMessage('Room join settings saved.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Could not save room join settings. Try again.');
    } finally { setSaving(false); }
  }

  if (loading) return <p role="status">Loading room join settings…</p>;
  if (!permissions) return (
    <div>
      <p role="alert">{message || 'Room join settings are unavailable.'}</p>
      <button className="button-secondary" type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
    </div>
  );

  return (
    <form className={styles.form} onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <fieldset disabled={!permissions.canManage || saving}>
        <legend>Who can join</legend>
        <label><input type="radio" name="join-policy" checked={!friendsOnly} onChange={() => setFriendsOnly(false)} /> Invited members and permitted guests</label>
        <label><input type="radio" name="join-policy" checked={friendsOnly} onChange={() => setFriendsOnly(true)} /> Friends of the room owner only</label>
      </fieldset>
      <p>Friends-only joining ends anonymous guest access when saved. Current members keep access.</p>
      {permissions.canManage ? (
        <button className="button-primary" type="submit" disabled={saving || friendsOnly === permissions.friendsOnly}>
          {saving ? 'Saving…' : 'Save settings'}
        </button>
      ) : <p>Only the room owner can change this setting.</p>}
      {message ? <p role={failed ? 'alert' : 'status'}>{message}</p> : null}
    </form>
  );
}
