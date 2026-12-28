import type { AdminProcessingFailureCode, AdminProcessingFailures } from '../../../../../../packages/contracts/admin-service-health';

const labels: Record<AdminProcessingFailureCode, string> = {
  probe_unavailable: 'Media probe unavailable',
  invalid_media: 'Invalid media',
  unsupported_codec: 'Unsupported codec',
  probe_timeout: 'Media probe timed out',
  transcode_timeout: 'Transcoding timed out',
  storage_limit: 'Storage limit reached',
  worker_error: 'Worker error',
  unknown: 'Unclassified failure',
};

export function ProcessingFailures({ failures }: { failures?: AdminProcessingFailures }) {
  if (!failures) return <p className="fine-print">Failure breakdown not reported.</p>;
  if (!failures.lastFailedAt) return <p className="fine-print">No current failed processing jobs.</p>;
  return (
    <section aria-labelledby="processing-failures-title">
      <h2 id="processing-failures-title">Processing failures</h2>
      <p>Latest failure among current failed jobs · {new Date(failures.lastFailedAt).toLocaleString()}</p>
      <dl className="account-details">
        {failures.byCode.map((failure) => (
          <div key={failure.code}>
            <dt>{labels[failure.code]}</dt>
            <dd>{failure.count.toLocaleString()} · Last failed {new Date(failure.lastFailedAt).toLocaleString()}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
