import { invoke } from '@tauri-apps/api/core';
import { useState } from 'react';
import { DesktopRoomNetworkQualityStatus } from './DesktopRoomNetworkQualityStatus';
import { readDesktopApiHealth } from './desktop-api-health';

export function DesktopConnectionDiagnostics() {
  const [status, setStatus] = useState<'idle' | 'checking' | 'ready' | 'starting' | 'unavailable'>('idle');
  const [checkRevision, setCheckRevision] = useState(0);

  async function check() {
    setCheckRevision((value) => value + 1);
    setStatus('checking');
    try {
      const result = readDesktopApiHealth(await invoke<unknown>('desktop_check_api'));
      if (!result) throw new Error('Invalid response');
      setStatus(!result.live ? 'unavailable' : result.ready ? 'ready' : 'starting');
    } catch { setStatus('unavailable'); }
  }

  return (
    <section className="desktop-playback-settings" aria-labelledby="desktop-connection-diagnostics-title">
      <h3 id="desktop-connection-diagnostics-title">Connection diagnostics</h3>
      <p role="status">{status === 'idle' ? 'Check the shared API connection.' : status === 'checking' ? 'Checking…' :
        status === 'ready' ? 'The shared API is ready.' : status === 'starting' ? 'The API is responding but is not ready yet.' :
          'Could not reach the shared API. Check your connection and try again.'}</p>
      <DesktopRoomNetworkQualityStatus key={checkRevision} />
      <button className="secondary-button" type="button" disabled={status === 'checking'} onClick={() => void check()}>Check connection</button>
    </section>
  );
}
