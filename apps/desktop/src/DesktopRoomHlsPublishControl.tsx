import type { useDesktopRoomHlsPublisher } from './useDesktopRoomHlsPublisher';

export function DesktopRoomHlsPublishControl({ publisher, canStart, active, busy, onStart, onStop }: {
  publisher: ReturnType<typeof useDesktopRoomHlsPublisher>; canStart: boolean; active: boolean; busy: boolean;
  onStart(): void; onStop(): void;
}) {
  return <section className="desktop-hls-controls" aria-label="Room HLS relay">
    {publisher.phase === 'idle' && !active
      ? <button type="button" className="secondary-button" disabled={!canStart} onClick={onStart}>Publish via HLS relay</button>
      : <button type="button" className="secondary-button" disabled={busy} onClick={onStop}>Stop HLS relay</button>}
    {publisher.phase === 'starting' && <p role="status">Preparing the relay…</p>}
    {publisher.phase === 'publishing' && <p role="status">Publishing the room relay.</p>}
    {publisher.error && <p role="alert">{publisher.error}</p>}
  </section>;
}
