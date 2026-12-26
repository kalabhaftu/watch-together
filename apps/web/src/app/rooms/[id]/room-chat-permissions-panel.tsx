'use client';

import { RoomChatClearControls } from './room-chat-clear-controls';
import { useEffect, useState } from 'react';
import type { RoomChatPermissions } from '../../../../../../packages/contracts/room-chat-permissions';
import { getRoomChatPermissions, updateRoomChatPermissions } from './room-chat-permissions-client';

export function RoomChatPermissionsPanel({ roomId }: { roomId: string }) {
  const [permissions, setPermissions] = useState<RoomChatPermissions | null>(null);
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
    void getRoomChatPermissions(roomId).then((value) => {
      if (active) setPermissions(value);
    }).catch((error: unknown) => {
      if (!active) return;
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Could not load chat permissions.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [roomId, attempt]);

  async function toggle() {
    if (!permissions?.canManage || saving) return;
    setSaving(true);
    setMessage('');
    setFailed(false);
    try {
      const updated = await updateRoomChatPermissions(roomId, !permissions.chatEnabled);
      setPermissions(updated);
      setMessage(updated.chatEnabled ? 'Room chat enabled.' : 'Room chat disabled. Existing messages remain visible.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Could not update chat permissions.');
      setPermissions(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="room-access" aria-labelledby="room-chat-permissions-title">
      <div className="room-section-heading">
        <div>
          <h3 id="room-chat-permissions-title">Room chat</h3>
          <p>{loading ? 'Loading chat permissions…' : permissions
            ? `${permissions.chatEnabled ? 'Enabled' : 'Disabled'} · Control whether new messages can be posted. Existing messages remain visible.`
            : 'Chat permissions are unavailable.'}</p>
        </div>
        {permissions?.canManage ? (
          <button className="button-secondary" type="button" disabled={saving} onClick={() => void toggle()}>
            {saving ? 'Saving…' : permissions.chatEnabled ? 'Disable chat' : 'Enable chat'}
          </button>
        ) : !loading && !permissions ? (
          <button className="button-secondary" type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
        ) : null}
      </div>
      {permissions?.canManage ? <RoomChatClearControls roomId={roomId} /> : null}
      {message ? <p className={`room-access-message${failed ? ' is-error' : ''}`} role={failed ? 'alert' : 'status'}>{message}</p> : null}
    </section>
  );
}
