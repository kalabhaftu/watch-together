import { useCallback, useEffect, useRef, useState } from 'react';
import type { SharedBrowserSession } from '../../../packages/contracts/shared-browser';
import {
  loadDesktopSharedBrowser, setDesktopSharedBrowserController, startDesktopSharedBrowser, stopDesktopSharedBrowser,
} from './desktop-shared-browser-client';
import type { RoomMember } from './desktop-contracts';
import { DesktopSharedBrowserViewer } from './DesktopSharedBrowserViewer';

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The shared browser service could not be reached.';
}

export function DesktopSharedBrowserSession({ roomId, isOwner, ownerId, accountId, members }: {
  roomId: string; isOwner: boolean; ownerId: string; accountId: string; members: RoomMember[];
}) {
  const [open, setOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [session, setSession] = useState<SharedBrowserSession | null>(null);
  const [screen, setScreen] = useState<'default' | '960x540@15'>('default');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const startRequest = useRef<{ id: string; screen: 'default' | '960x540@15' } | null>(null);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const next = await loadDesktopSharedBrowser(roomId);
      setSession(next);
      setLoaded(true);
      setError('');
      if (next && (next.status === 'starting' || next.status === 'running')) startRequest.current = null;
    } catch (cause) {
      setError(errorMessage(cause));
      setLoaded(false);
      setViewerOpen(false);
    } finally { inFlight.current = false; }
  }, [roomId]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    const timer = window.setInterval(() => { if (!inFlight.current) void refresh(); }, 15_000);
    return () => window.clearInterval(timer);
  }, [open, refresh]);

  useEffect(() => { setViewerOpen(false); }, [session?.id]);

  async function start() {
    if (!isOwner || busy || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      startRequest.current ??= { id: crypto.randomUUID(), screen };
      const attempt = startRequest.current;
      setSession(await startDesktopSharedBrowser(roomId, attempt.id, attempt.screen === 'default' ? undefined : attempt.screen));
      startRequest.current = null;
      setLoaded(true);
    } catch (cause) {
      setError(`${errorMessage(cause)} Refresh before retrying the start.`);
      setLoaded(false);
    } finally { inFlight.current = false; setBusy(false); }
  }

  async function stop() {
    if (!isOwner || !session || busy || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      setSession(await stopDesktopSharedBrowser(roomId, session.id));
      setLoaded(true);
    } catch (cause) {
      setError(`${errorMessage(cause)} Refresh to confirm the session status.`);
      setLoaded(false);
    } finally { inFlight.current = false; setBusy(false); }
  }

  async function changeController(targetUserId: string | null) {
    if (!isOwner || !session || session.status !== 'running' || busy || inFlight.current) return;
    if (targetUserId !== null && targetUserId !== ownerId.toLowerCase() &&
      !members.some((member) => member.userId.toLowerCase() === targetUserId)) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      setSession(await setDesktopSharedBrowserController(roomId, session, targetUserId));
    } catch (cause) {
      setError(`${errorMessage(cause)} Refresh to confirm the controller.`);
      setLoaded(false);
      setViewerOpen(false);
    } finally { inFlight.current = false; setBusy(false); }
  }

  const active = session && ['starting', 'running', 'stopping'].includes(session.status);
  const controller = session?.controllerUserId ?? null;
  const otherMembers = members.filter((member) => member.userId.toLowerCase() !== ownerId.toLowerCase());
  const unknownController = controller !== null && controller !== ownerId.toLowerCase() &&
    !otherMembers.some((member) => member.userId.toLowerCase() === controller);
  return <details className="action-card" onToggle={(event) => {
    setOpen(event.currentTarget.open);
    if (!event.currentTarget.open) setViewerOpen(false);
  }}>
    <summary>Shared browser session</summary>
    <p className="field-hint">Shared browser sessions are available to current room members.</p>
    {open && <>
      <p role="status">{!loaded && !error ? 'Loading session status…' : loaded ? `Session: ${session?.status ?? 'none'}` : ''}</p>
      {error && <p role="alert">{error}</p>}
      <button className="secondary-button" type="button" disabled={busy} onClick={() => void refresh()}>Refresh status</button>
      {isOwner && loaded && !active && <>
        <label className="field-label">Display quality
          <select value={screen} disabled={busy || Boolean(startRequest.current)} onChange={(event) => {
            const value = event.currentTarget.value;
            if (value === 'default' || value === '960x540@15') setScreen(value);
          }}>
            <option value="default">Server default</option>
            <option value="960x540@15">Low bandwidth · 540p, 15 fps</option>
          </select>
        </label>
        <button className="secondary-button" type="button" disabled={busy} onClick={() => void start()}>Start session</button>
      </>}
      {isOwner && active && <button className="secondary-button" type="button" disabled={busy || session?.status === 'stopping'}
        onClick={() => void stop()}>Stop session</button>}
      {loaded && session?.status === 'running' && (viewerOpen
        ? <DesktopSharedBrowserViewer key={session.id} roomId={roomId} sessionId={session.id}
            revision={session.revision} authorized={controller === accountId.toLowerCase()} onClose={() => setViewerOpen(false)} />
        : <button className="secondary-button" type="button" onClick={() => setViewerOpen(true)}>Join browser</button>)}
      {isOwner && loaded && session?.status === 'running' && <label className="field-label">Browser controller
        <select value={controller ?? ''} disabled={busy} onChange={(event) => void changeController(event.currentTarget.value || null)}>
          <option value="">No one (view only)</option>
          <option value={ownerId.toLowerCase()}>Room owner</option>
          {unknownController && <option value={controller!} disabled>Assigned member</option>}
          {otherMembers.map((member) => <option key={member.userId} value={member.userId.toLowerCase()}>
            {member.displayName} (@{member.username})
          </option>)}
        </select>
      </label>}
    </>}
  </details>;
}
