import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { listDesktopDirectConversations } from './desktop-direct-messages-client';
import { DesktopDirectCallController } from './desktop-direct-call-controller';
import { DesktopDirectCallMedia } from './DesktopDirectCallMedia';

const CallsContext = createContext<DesktopDirectCallController | null>(null);

export function useDesktopDirectCallActions() { return useContext(CallsContext); }

export function DesktopDirectCallsProvider({ accountId, children }: { accountId: string | null; children: ReactNode }) {
  const controller = useMemo(() => accountId ? new DesktopDirectCallController(accountId.toLowerCase()) : null, [accountId]);
  return controller
    ? <CallsContext.Provider value={controller}><CallSession controller={controller}>{children}</CallSession></CallsContext.Provider>
    : <CallsContext.Provider value={null}>{children}</CallsContext.Provider>;
}

function CallSession({ controller, children }: { controller: DesktopDirectCallController; children: ReactNode }) {
  const calls = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [peerName, setPeerName] = useState<string | null>(null);
  const conversationId = calls.call?.conversationId;
  useEffect(() => {
    controller.startPolling();
    return () => controller.dispose();
  }, [controller]);
  useEffect(() => {
    let active = true;
    setPeerName(null);
    if (conversationId) void listDesktopDirectConversations().then((items) => {
      if (active) setPeerName(items.find((item) => item.id.toLowerCase() === conversationId.toLowerCase())?.peer.displayName ?? null);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [conversationId]);
  const { call, incoming, media, busy, connecting, error } = calls;
  const local = media?.room.localParticipant;
  return <>{children}
    {(call || error) && <aside className="desktop-direct-call-panel" aria-label="Direct call">
      <strong>{incoming ? `Incoming ${call?.kind} call${peerName ? ` from ${peerName}` : ''}`
        : call?.status === 'ringing' ? `Calling${peerName ? ` ${peerName}` : ''}…`
          : call ? `Call${peerName ? ` with ${peerName}` : ''}` : 'Call unavailable'}</strong>
      {error && <p role="alert">{error}</p>}
      {media && <DesktopDirectCallMedia media={media} video={call?.kind === 'video'} revision={calls.mediaRevision} />}
      {connecting && <p role="status">Connecting media…</p>}
      <div className="desktop-direct-call-actions">
        {incoming && <>
          <button className="primary-button" disabled={busy} onClick={() => void controller.accept()}>Accept</button>
          <button className="secondary-button" disabled={busy} onClick={() => void controller.decline()}>Decline</button>
        </>}
        {call?.status === 'active' && !media && !connecting && <button className="primary-button" disabled={busy} onClick={() => controller.join()}>Join call</button>}
        {local && <>
          <button className="secondary-button" onClick={() => void controller.setMicrophoneEnabled(!local.isMicrophoneEnabled)}>{local.isMicrophoneEnabled ? 'Mute microphone' : 'Unmute microphone'}</button>
          {call?.kind === 'video' && <button className="secondary-button" onClick={() => void controller.setCameraEnabled(!local.isCameraEnabled)}>{local.isCameraEnabled ? 'Turn camera off' : 'Turn camera on'}</button>}
          <button className="secondary-button" onClick={() => void controller.startAudio()}>Enable call audio</button>
        </>}
        {call && !incoming && <button className="secondary-button" disabled={busy} onClick={() => void controller.end()}>{call.status === 'ringing' ? 'Cancel call' : 'End call'}</button>}
        {!call && error && <button className="secondary-button" onClick={() => controller.clearError()}>Dismiss</button>}
      </div>
    </aside>}
  </>;
}
