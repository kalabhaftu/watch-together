import { useBrowserNetworkEstimate } from '../media-playback/use-browser-network-estimate';

export function ConnectionNetworkEstimate() {
  const estimate = useBrowserNetworkEstimate();
  return (
    <section aria-labelledby="local-network-title">
      <h2 id="local-network-title">Local network</h2>
      <div role="status" aria-live="polite">
        {estimate.state === 'checking' ? <p>Checking browser information…</p> : (
          <>
            <p>Browser reports {estimate.online ? 'online' : 'offline'}.</p>
            {estimate.state === 'unsupported' ? <p>Network estimates are unavailable.</p> : (
              <>
                <p>{estimate.estimateSource === 'app-round-trip'
                  ? 'App round trip'
                  : 'Browser estimate'}
                  {estimate.rttMs !== null ? ` · about ${Math.round(estimate.rttMs)} ms` : ''}
                </p>
                {estimate.downlinkMbps !== null ? <p>Estimated downlink · about {Number(estimate.downlinkMbps.toFixed(2))} Mbps</p> : null}
                {estimate.estimateSource === 'browser' && estimate.saveData ? <p>Browser Data Saver is on.</p> : null}
              </>
            )}
          </>
        )}
      </div>
      <p className="fine-print">These estimates can be incomplete or inaccurate. They do not measure room media quality or upload speed.</p>
    </section>
  );
}
