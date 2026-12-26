'use client';

import { useEffect, useState } from 'react';
import type { RoomPlaybackPermissions } from '../../../../../../packages/contracts/room-playback-permissions';
import { getRoomPlaybackPermissions, updateRoomPlaybackPermissions } from './room-playback-permissions-client';

export function RoomPlaybackPermissionsPanel({ roomId }: { roomId: string }) {
  const [permissions, setPermissions] = useState<RoomPlaybackPermissions | null>(null);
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
    void getRoomPlaybackPermissions(roomId).then((value) => {
      if (active) setPermissions(value);
    }).catch((error: unknown) => {
      if (!active) return;
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Could not load playback permissions.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [roomId, attempt]);

  async function toggle() {
    if (!permissions?.canManage || saving) return;
    setSaving(true);
    setMessage('');
    setFailed(false);
    try {
      const updated = await updateRoomPlaybackPermissions(roomId, !permissions.memberPlaybackEnabled);
      setPermissions(updated);
      setMessage(updated.memberPlaybackEnabled ? 'Member playback controls enabled.' : 'Member playback controls disabled.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Could not update playback permissions.');
      setPermissions(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="room-access" aria-labelledby="room-playback-permissions-title">
      <div className="room-section-heading">
        <div>
          <h3 id="room-playback-permissions-title">Member and guest playback controls</h3>
          <p>{loading ? 'Loading playback permissions…' : permissions
            ? `${permissions.memberPlaybackEnabled ? 'Enabled' : 'Disabled'} · Members and invited guests can play, pause, seek and change speed when enabled.`
            : 'Playback permissions are unavailable.'}</p>
        </div>
        {permissions?.canManage ? (
          <button className="button-secondary" type="button" disabled={saving} onClick={() => void toggle()}>
            {saving ? 'Saving…' : permissions.memberPlaybackEnabled ? 'Disable controls' : 'Enable controls'}
          </button>
        ) : !loading && !permissions ? (
          <button className="button-secondary" type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
        ) : null}
      </div>
      {message ? <p className={`room-access-message${failed ? ' is-error' : ''}`} role={failed ? 'alert' : 'status'}>{message}</p> : null}
    </section>
  );
}
