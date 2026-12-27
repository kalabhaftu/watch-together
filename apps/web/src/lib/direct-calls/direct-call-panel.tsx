'use client';

import Link from 'next/link';
import { DirectCallMedia } from './direct-call-media';
import type { useDirectCalls } from './use-direct-calls';
import { useDirectCallPeer } from './use-direct-call-peer';
import styles from './direct-call-panel.module.css';

export function DirectCallPanel({ calls, userId }: { calls: ReturnType<typeof useDirectCalls>; userId: string }) {
  const { call, controller, media, busy, connecting, incoming, error } = calls;
  const peerName = useDirectCallPeer(call?.conversationId ?? null);
  if (!controller || (!call && !error)) return null;
  const peerId = call ? (call.callerId === userId ? call.calleeId : call.callerId) : null;
  const local = media?.room.localParticipant;
  return <aside className={styles.panel} aria-label="Direct call">
    <div className={styles.heading}>
      <strong>{incoming ? `Incoming ${call?.kind} call${peerName ? ` from ${peerName}` : ''}`
        : call?.status === 'ringing' ? `Calling${peerName ? ` ${peerName}` : ''}…`
          : call ? `Call${peerName ? ` with ${peerName}` : ''}` : 'Call unavailable'}</strong>
      {peerId && <Link href={`/messages?userId=${encodeURIComponent(peerId)}`}>Open messages</Link>}
    </div>
    {error && <p role="alert">{error}</p>}
    {media && <DirectCallMedia media={media} video={call?.kind === 'video'} revision={calls.mediaRevision} />}
    {connecting && <p role="status">Connecting media…</p>}
    <div className={styles.actions}>
      {incoming && <>
        <button className="button-primary" disabled={busy} onClick={() => void controller.accept()}>Accept</button>
        <button className="button-secondary" disabled={busy} onClick={() => void controller.decline()}>Decline</button>
      </>}
      {call?.status === 'active' && !media && !connecting &&
        <button className="button-primary" disabled={busy} onClick={() => controller.join()}>Join call</button>}
      {local && <>
        <button className="button-secondary" onClick={() => void controller.setMicrophoneEnabled(!local.isMicrophoneEnabled)}>
          {local.isMicrophoneEnabled ? 'Mute microphone' : 'Unmute microphone'}
        </button>
        {call?.kind === 'video' && <button className="button-secondary" onClick={() => void controller.setCameraEnabled(!local.isCameraEnabled)}>
          {local.isCameraEnabled ? 'Turn camera off' : 'Turn camera on'}
        </button>}
        <button className="button-secondary" onClick={() => void controller.startAudio()}>Enable call audio</button>
      </>}
      {call && !incoming && <button className="button-secondary" disabled={busy} onClick={() => void controller.end()}>
        {call.status === 'ringing' ? 'Cancel call' : 'End call'}
      </button>}
      {!call && error && <button className="button-secondary" onClick={() => controller.clearError()}>Dismiss</button>}
    </div>
  </aside>;
}
