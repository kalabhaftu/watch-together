'use client';

import { useState } from 'react';
import { ConnectionNetworkEstimate } from './connection-network-estimate';
import { useConnectionStatus } from './use-connection-status';
import { DocumentPerformanceDiagnostics } from '../performance/document-performance-diagnostics';
import { DevicePerformanceSettings } from '../performance/device-performance-settings';

export function ConnectionDiagnostics() {
  const [check, setCheck] = useState(0);
  const status = useConnectionStatus(check);
  return (
    <div className="auth-result">
      <section aria-labelledby="watch-connection-title">
        <h2 id="watch-connection-title">Watch connection</h2>
        <p role="status">{status === 'checking' ? 'Checking…' : status === 'reachable'
          ? 'The Watch service is reachable.' : status === 'limited'
            ? 'Watch is responding, but some features may be temporarily unavailable.'
            : 'Could not reach the Watch service. Try again shortly.'}</p>
      </section>
      <ConnectionNetworkEstimate key={check} />
      <DevicePerformanceSettings />
      <DocumentPerformanceDiagnostics />
      <button className="button-secondary" type="button" onClick={() => setCheck((value) => value + 1)} disabled={status === 'checking'}>
        Refresh connection check
      </button>
    </div>
  );
}
