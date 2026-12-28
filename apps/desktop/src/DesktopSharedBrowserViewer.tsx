import { useEffect, useRef, useState } from 'react';
import {
  mountNekoViewer, type SharedBrowserMediaStatus, type SharedBrowserNekoHandle, type SharedBrowserNekoStatus,
} from '../../../packages/shared-browser/neko-adapter';
import { SharedBrowserInputSurface } from './DesktopSharedBrowserInputSurface';
import { normalizeSharedBrowserAddress, sendSharedBrowserNavigation, type SharedBrowserNavigation } from '../../../packages/shared-browser/remote-navigation';
import { closeDesktopBrowserBridge, loadDesktopNekoClient, openDesktopBrowserBridge, validDesktopBridgeUrl } from './desktop-shared-browser-bridge';
import './styles/shared-browser-viewer.css';

export function DesktopSharedBrowserViewer({ roomId, sessionId, revision, authorized, onClose }: {
  roomId: string; sessionId: string; revision: number; authorized: boolean; onClose(): void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const authorizedRef = useRef(authorized);
  authorizedRef.current = authorized;
  const mediaRef = useRef<SharedBrowserMediaStatus>('waiting');
  const [handle, setHandle] = useState<SharedBrowserNekoHandle | null>(null);
  const [connection, setConnection] = useState<SharedBrowserNekoStatus>('disconnected');
  const [media, setMedia] = useState<SharedBrowserMediaStatus>('waiting');
  const [muted, setMuted] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [address, setAddress] = useState('');
  const [navigating, setNavigating] = useState(false);
  const activeInput = useRef<SharedBrowserNekoHandle['input']>(null);
  activeInput.current = handle?.input ?? null;

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const abort = new AbortController();
    let mounted: SharedBrowserNekoHandle | null = null;
    let unsubscribe: (() => void)[] = [];
    let renewal: number | undefined;
    const dispose = () => {
      if (renewal !== undefined) window.clearTimeout(renewal);
      renewal = undefined;
      unsubscribe.forEach((stop) => stop());
      unsubscribe = [];
      mounted?.dispose();
      mounted = null;
      mediaRef.current = 'waiting';
    };
    const connect = async () => {
      setError('');
      setConnection('connecting');
      setMedia('waiting');
      try {
        const bridge = await openDesktopBrowserBridge(roomId, sessionId);
        if (abort.signal.aborted) return;
        const viewer = await mountNekoViewer({
          container: element, gatewayUrl: bridge.bridgeUrl, expiresAt: bridge.expiresAt,
          validateGatewayUrl: (url) => validDesktopBridgeUrl(url, roomId, sessionId),
          loadClient: loadDesktopNekoClient, signal: abort.signal,
          isAuthorizedController: () => authorizedRef.current && mediaRef.current === 'playing',
        });
        if (abort.signal.aborted) { viewer.dispose(); return; }
        mounted = viewer;
        setHandle(viewer);
        unsubscribe = [
          viewer.subscribe(setConnection),
          viewer.subscribeMedia((status) => { mediaRef.current = status; setMedia(status); }),
          viewer.subscribeAudioMuted(setMuted),
        ];
        const remaining = Date.parse(bridge.expiresAt) - Date.now();
        renewal = window.setTimeout(() => {
          dispose();
          setHandle(null);
          setConnection('connecting');
          setMedia('waiting');
          void closeDesktopBrowserBridge(roomId, sessionId).then(() => {
            if (!abort.signal.aborted) void connect();
          }).catch(() => { if (!abort.signal.aborted) setError('Could not renew the browser connection. Reconnect to try again.'); });
        }, Math.max(1_000, remaining - Math.min(15_000, remaining / 3)));
      } catch {
        if (abort.signal.aborted) return;
        dispose();
        setHandle(null);
        setConnection('disconnected');
        setError('The shared browser could not connect. Reconnect to try again.');
        void closeDesktopBrowserBridge(roomId, sessionId).catch(() => undefined);
      }
    };
    void connect();
    return () => {
      abort.abort();
      dispose();
      void closeDesktopBrowserBridge(roomId, sessionId).catch(() => undefined);
    };
  // A controller change needs a new gateway grant and Neko profile.
  }, [roomId, sessionId, revision, attempt]);

  async function navigate(action: SharedBrowserNavigation) {
    const input = activeInput.current;
    if (!input || navigating || !authorizedRef.current) return;
    if (typeof action === 'object' && !normalizeSharedBrowserAddress(action.address)) {
      setError('Enter an HTTP or HTTPS address without credentials or a custom port.');
      return;
    }
    setNavigating(true);
    setError('');
    try {
      await sendSharedBrowserNavigation(input, action, () => activeInput.current === input && authorizedRef.current && mediaRef.current === 'playing');
      if (typeof action === 'object') setAddress('');
    } catch { setError('Browser navigation could not be sent.'); }
    finally { setNavigating(false); }
  }

  const ready = connection === 'connected' && media === 'playing';
  return <section aria-label="Shared browser viewer" className="desktop-shared-browser-viewer">
    <div className="desktop-shared-browser-actions">
      <button type="button" className="secondary-button" onClick={onClose}>Close viewer</button>
      <button type="button" className="secondary-button" onClick={() => setAttempt((n) => n + 1)}>Reconnect</button>
      <button type="button" className="secondary-button" disabled={!handle} onClick={() => {
        if (handle) void handle.setAudioMuted(!muted).catch(() => setError('Audio could not be enabled.'));
      }}>{muted ? 'Enable audio' : 'Mute audio'}</button>
      {media === 'stalled' && <button type="button" className="secondary-button" onClick={() => void handle?.retryPlayback()}>Retry video</button>}
    </div>
    <p role="status">{ready ? (authorized ? 'Browser video playing · controller' : 'Browser video playing · view only') : `Browser connection: ${connection} · video ${media}`}</p>
    {error && <p role="alert">{error}</p>}
    <div className="desktop-shared-browser-screen">
      <div ref={container} className="desktop-shared-browser-media" />
      <SharedBrowserInputSurface handle={handle} controllerAuthorized={authorized && ready}
        connectionStatus={ready ? connection : 'disconnected'} describedBy="desktop-shared-browser-help"
        className="desktop-shared-browser-input" />
    </div>
    <p id="desktop-shared-browser-help" className="field-hint">Only the assigned controller can send input. Clipboard and file transfer are disabled.</p>
    {authorized && ready && <div className="desktop-shared-browser-actions">
      <button type="button" className="secondary-button" disabled={navigating} onClick={() => void navigate('back')}>Back</button>
      <button type="button" className="secondary-button" disabled={navigating} onClick={() => void navigate('forward')}>Forward</button>
      <button type="button" className="secondary-button" disabled={navigating} onClick={() => void navigate('refresh')}>Refresh</button>
      <form onSubmit={(event) => { event.preventDefault(); void navigate({ address }); }}>
        <label>Open address <input type="url" value={address} maxLength={2048} autoComplete="off" required
          onChange={(event) => setAddress(event.currentTarget.value)} /></label>
        <button type="submit" className="secondary-button" disabled={navigating || !address.trim()}>Go</button>
      </form>
    </div>}
  </section>;
}
