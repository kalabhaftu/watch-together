'use client';

import { useEffect, useState } from 'react';
import { readRoomLifecycle, type RoomLifecycle } from '../../../../../../packages/contracts/room-lifecycle';
import { roomRequest } from '../../room-request';

export function RoomLifecyclePanel({ roomId }: { roomId: string }) {
  const [lifecycle, setLifecycle] = useState<RoomLifecycle | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const path = `/api/rooms/${encodeURIComponent(roomId)}/lifecycle`;
  useEffect(() => {
    let active = true;
    void roomRequest(path, 'GET').then((value) => {
      const result = readRoomLifecycle(value);
      if (!result) throw new Error('Invalid lifecycle response');
      if (active) setLifecycle(result);
    }).catch(() => { if (active) setError('Room lifetime could not be loaded. Reload the page to try again.'); });
    return () => { active = false; };
  }, [path]);

  async function promote() {
    if (busy || !lifecycle?.canManage) return;
    setBusy(true); setError('');
    try {
      const result = readRoomLifecycle(await roomRequest(path, 'PATCH', { permanent: true }));
      if (!result || result.expiresAt !== null) throw new Error('Unconfirmed');
      setLifecycle(result);
    } catch { setError('The change could not be confirmed. Reload the room to check its lifetime.'); }
    finally { setBusy(false); }
  }

  if (!lifecycle?.expiresAt && !error) return null;
  return (
    <section className="room-access" aria-label="Room lifetime">
      {lifecycle?.expiresAt && <p>Temporary room. Expires {new Date(lifecycle.expiresAt).toLocaleString()}.</p>}
      {lifecycle?.expiresAt && lifecycle.canManage && <button className="button-secondary" type="button"
        disabled={busy} onClick={() => void promote()}>{busy ? 'Saving…' : 'Make room permanent'}</button>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
