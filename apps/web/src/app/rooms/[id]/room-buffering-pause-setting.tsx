'use client';

import { useEffect, useState } from 'react';
import type { RoomBufferingPausePolicy } from '../../../../../../packages/contracts/room-buffering-pause';
import { getBufferingPausePolicy, updateBufferingPausePolicy } from './room-buffering-pause-client';

export function RoomBufferingPauseSetting({ roomId }: { roomId: string }) {
  const [policy, setPolicy] = useState<RoomBufferingPausePolicy | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setPolicy(null);
    setError('');
    void getBufferingPausePolicy(roomId).then((value) => { if (active) setPolicy(value); })
      .catch(() => { if (active) setError('Could not load buffering settings.'); });
    return () => { active = false; };
  }, [roomId, attempt]);

  async function toggle() {
    if (!policy?.canManage || saving) return;
    setSaving(true);
    setError('');
    try { setPolicy(await updateBufferingPausePolicy(roomId, !policy.enabled)); }
    catch { setError('Could not save the buffering setting.'); }
    finally { setSaving(false); }
  }

  return <section className="room-access" aria-labelledby="room-buffering-pause-title">
    <div className="room-section-heading">
      <div>
        <h3 id="room-buffering-pause-title">Pause for buffering</h3>
        <p>{policy ? `${policy.enabled ? 'Enabled' : 'Disabled'} · Pause room playback when a signed-in member’s web video buffers. Resume manually.`
          : error ? 'Setting unavailable.' : 'Loading buffering setting…'}</p>
      </div>
      {policy?.canManage ? <button className="button-secondary" type="button" disabled={saving} onClick={() => void toggle()}>
        {saving ? 'Saving…' : policy.enabled ? 'Disable' : 'Enable'}
      </button> : error && !policy ? <button className="button-secondary" type="button" onClick={() => setAttempt((n) => n + 1)}>Try again</button> : null}
    </div>
    {error ? <p role="alert" className="room-access-message is-error">{error}</p> : null}
  </section>;
}
