'use client';

export function PlaybackReconnectNotice({ onRetry }: { onRetry(): void }) {
  return (
    <div className="form-message" role="status" aria-live="polite">
      <p>Room sync is interrupted. Playback may continue using the last known room state.</p>
      <button className="button-secondary" type="button" onClick={onRetry}>Retry sync</button>
    </div>
  );
}
