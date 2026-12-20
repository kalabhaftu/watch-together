'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { authRequest, readPublicUser } from '../../auth-client';
import type { RoomMember } from '../../room-contracts';
import {
  joinSharedBrowserSession,
  loadSharedBrowserSession,
  startSharedBrowserSession,
  stopSharedBrowserSession,
  updateSharedBrowserController,
} from './shared-browser-client';
import {
  mountSharedBrowserNeko,
  type SharedBrowserNekoHandle,
  type SharedBrowserNekoStatus,
} from './shared-browser-neko-adapter';
import { SharedBrowserInputSurface } from './shared-browser-input-surface';
import styles from './shared-browser-panel.module.css';
import type { SharedBrowserJoinResponse, SharedBrowserSession } from '../../../../../../packages/contracts/shared-browser';

type PanelAvailability = 'loading' | 'disabled' | 'ready' | 'unavailable';
type BusyAction = 'start' | 'join' | 'controller' | 'stop' | null;

type SharedBrowserPanelProps = {
  roomId: string;
  ownerId: string;
  isOwner: boolean;
  members: RoomMember[];
};

const videoFrameStyle: CSSProperties = {
  position: 'relative',
  width: '100%',
  aspectRatio: '16 / 9',
  minHeight: '18rem',
  overflow: 'hidden',
  background: '#09090b',
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function SharedBrowserPanel({ roomId, ownerId, isOwner, members }: SharedBrowserPanelProps) {
  const [availability, setAvailability] = useState<PanelAvailability>('loading');
  const [session, setSession] = useState<SharedBrowserSession | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [identityUnavailable, setIdentityUnavailable] = useState(false);
  const [busy, setBusy] = useState<BusyAction>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [joinCredential, setJoinCredential] = useState<SharedBrowserJoinResponse | null>(null);
  const [nekoHandle, setNekoHandle] = useState<SharedBrowserNekoHandle | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<SharedBrowserNekoStatus>('disconnected');
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const controllerAuthorizedRef = useRef(false);
  const requestInFlightRef = useRef(false);
  const refreshVersionRef = useRef(0);
  const sessionRef = useRef<SharedBrowserSession | null>(null);
  const availabilityRef = useRef(availability);

  const isAssignedController = Boolean(
    session && currentUserId && session.controllerUserId?.toLowerCase() === currentUserId.toLowerCase(),
  );
  controllerAuthorizedRef.current = isAssignedController;
  sessionRef.current = session;
  availabilityRef.current = availability;

  const refresh = useCallback(async (silent = false) => {
    if (requestInFlightRef.current) return;
    requestInFlightRef.current = true;
    const requestVersion = ++refreshVersionRef.current;
    if (!silent) setError('');
    try {
      const response = await loadSharedBrowserSession(roomId);
      if (requestVersion !== refreshVersionRef.current) return;
      if (response === null) {
        setAvailability('disabled');
        setSession(null);
        setJoinCredential(null);
        return;
      }
      setAvailability('ready');
      setSession(response.session);
      setError('');
      const previous = sessionRef.current;
      if (!response.session || response.session.status !== 'running' || previous?.id !== response.session.id) {
        setJoinCredential(null);
      }
    } catch (cause) {
      if (requestVersion !== refreshVersionRef.current) return;
      const message = errorMessage(cause, 'Could not load the shared browser.');
      if (!silent || availabilityRef.current === 'loading') {
        if (!sessionRef.current) setAvailability('unavailable');
        setError(message);
      } else {
        setError(message);
      }
    } finally {
      if (requestVersion === refreshVersionRef.current) requestInFlightRef.current = false;
    }
  }, [roomId]);

  useEffect(() => {
    refreshVersionRef.current += 1;
    requestInFlightRef.current = false;
    setAvailability('loading');
    setSession(null);
    setCurrentUserId(null);
    setIdentityUnavailable(false);
    setJoinCredential(null);
  }, [roomId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (availability !== 'ready') return;
    let disposed = false;
    void authRequest('me', 'GET')
      .then((result) => {
        const user = readPublicUser(result);
        if (!user) throw new Error('The account service returned an unexpected identity response.');
        if (!disposed) {
          setCurrentUserId(user.id);
          setIdentityUnavailable(false);
        }
      })
      .catch(() => {
        if (!disposed) {
          setCurrentUserId(null);
          setIdentityUnavailable(true);
        }
      });
    return () => { disposed = true; };
  }, [availability]);

  useEffect(() => {
    if (availability !== 'ready') return;
    let disposed = false;
    const refreshIfVisible = () => {
      if (!disposed && document.visibilityState === 'visible') void refresh(true);
    };
    const timer = window.setInterval(refreshIfVisible, 15_000);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [availability, refresh]);

  useEffect(() => {
    if (!joinCredential || !videoContainerRef.current) return;
    const abort = new AbortController();
    let handle: SharedBrowserNekoHandle | null = null;
    let unsubscribe = () => {};
    setConnectionStatus('connecting');
    void mountSharedBrowserNeko({
      container: videoContainerRef.current,
      join: joinCredential,
      isAuthorizedController: () => controllerAuthorizedRef.current,
      signal: abort.signal,
    }).then((mounted) => {
      if (abort.signal.aborted) {
        mounted.dispose();
        return;
      }
      handle = mounted;
      setNekoHandle(mounted);
      unsubscribe = mounted.subscribe((status) => setConnectionStatus(status));
    }).catch((cause) => {
      if (!abort.signal.aborted) {
        setConnectionStatus('disconnected');
        setError(errorMessage(cause, 'Could not connect to the shared browser. Try joining again.'));
      }
    });
    return () => {
      abort.abort();
      unsubscribe();
      handle?.dispose();
      setNekoHandle((current) => current === handle ? null : current);
      setConnectionStatus('disconnected');
    };
  }, [joinCredential]);

  const start = async () => {
    if (!isOwner || busy) return;
    setBusy('start');
    setError('');
    setNotice('');
    try {
      const started = await startSharedBrowserSession(roomId);
      setSession(started);
      setAvailability('ready');
      setNotice('The shared browser is starting.');
    } catch (cause) {
      setError(errorMessage(cause, 'Could not start the shared browser. Try again.'));
    } finally {
      setBusy(null);
    }
  };

  const join = async () => {
    if (!session || session.status !== 'running' || busy) return;
    setBusy('join');
    setError('');
    setNotice('');
    setJoinCredential(null);
    try {
      const credential = await joinSharedBrowserSession(roomId, session.id);
      setJoinCredential(credential);
      setNotice('Connecting to the shared browser…');
    } catch (cause) {
      setError(errorMessage(cause, 'Could not join the shared browser. Refresh and try again.'));
    } finally {
      setBusy(null);
    }
  };

  const changeController = async (value: string) => {
    if (!session || !isOwner || busy) return;
    const targetUserId = value === 'none' ? null : value;
    if (targetUserId !== null && ![ownerId, ...members.map((member) => member.userId)].some((id) => id.toLowerCase() === targetUserId.toLowerCase())) {
      setError('Choose a current room member.');
      return;
    }
    setBusy('controller');
    setError('');
    setNotice('');
    try {
      const updated = await updateSharedBrowserController(roomId, session, targetUserId);
      setSession(updated);
      setNotice(targetUserId === null ? 'Control is disabled. Everyone can view.' : 'The controller assignment was updated.');
    } catch (cause) {
      setError(errorMessage(cause, 'Could not update the controller. Refresh and try again.'));
    } finally {
      setBusy(null);
    }
  };

  const stop = async () => {
    if (!session || !isOwner || busy) return;
    setBusy('stop');
    setError('');
    setNotice('');
    try {
      await stopSharedBrowserSession(roomId, session.id);
      setSession(null);
      setJoinCredential(null);
      setNotice('The shared browser was stopped.');
    } catch (cause) {
      setError(errorMessage(cause, 'Could not stop the shared browser. Try again.'));
    } finally {
      setBusy(null);
    }
  };

  if (availability === 'loading') {
    return <p className="auth-status" role="status" aria-live="polite">Checking shared browser availability…</p>;
  }
  if (availability === 'disabled') return null;
  if (availability === 'unavailable' && !session) {
    return (
      <section className={styles.panel} aria-labelledby="shared-browser-title">
        <h3 id="shared-browser-title">Shared browser</h3>
        <p className={styles.error} role="alert">{error}</p>
        <button className="button-secondary" type="button" onClick={() => void refresh()}>Try again</button>
      </section>
    );
  }

  const selectedController = session?.controllerUserId?.toLowerCase() ?? 'none';
  const controllerMembers = members.filter((member) => member.userId.toLowerCase() !== ownerId.toLowerCase());
  const inputEnabled = isAssignedController && connectionStatus === 'connected' && Boolean(nekoHandle?.input);

  return (
    <section className={styles.panel} aria-labelledby="shared-browser-title">
      <div className="room-section-heading">
        <div>
          <h3 id="shared-browser-title">Shared browser</h3>
          <p>Browse together in the room’s isolated browser session.</p>
        </div>
        <button className="button-secondary" type="button" onClick={() => void refresh()} disabled={busy !== null}>
          Refresh
        </button>
      </div>

      {session ? (
        <>
          <p role="status" aria-live="polite">
            Session status: {session.status}{session.controllerUserId ? ` · Controller: ${controllerMembers.find((member) => member.userId.toLowerCase() === session.controllerUserId?.toLowerCase())?.displayName ?? (session.controllerUserId.toLowerCase() === ownerId.toLowerCase() ? 'room owner' : 'assigned member')}` : ' · View only'}
          </p>
          {isOwner ? (
            <div className={styles.controllerPicker}>
              <label htmlFor="shared-browser-controller">Who can control this browser?</label>
              <select
                id="shared-browser-controller"
                value={selectedController}
                onChange={(event) => void changeController(event.currentTarget.value)}
                disabled={session.status !== 'running' || busy !== null}
              >
                <option value="none">No one (view only)</option>
                <option value={ownerId.toLowerCase()}>Room owner</option>
                {controllerMembers.map((member) => (
                  <option key={member.userId} value={member.userId.toLowerCase()}>{member.displayName} (@{member.username})</option>
                ))}
              </select>
            </div>
          ) : null}

          {session.status === 'running' ? (
            <div className="room-actions">
              <button className="button-primary" type="button" onClick={() => void join()} disabled={busy !== null}>
                {busy === 'join' ? 'Joining…' : joinCredential ? 'Reconnect' : 'Join browser'}
              </button>
              {isOwner ? (
                <button className="button-secondary" type="button" onClick={() => void stop()} disabled={busy !== null}>
                  {busy === 'stop' ? 'Stopping…' : 'Stop browser'}
                </button>
              ) : null}
            </div>
          ) : isOwner ? (
            <button className="button-secondary" type="button" onClick={() => void stop()} disabled={busy !== null}>
              {busy === 'stop' ? 'Stopping…' : session.status === 'stopping' ? 'Retry stop' : 'Stop browser'}
            </button>
          ) : null}

          {joinCredential ? (
            <div className={styles.stage}>
              <p id="shared-browser-input-help" className="fine-print">
                {inputEnabled ? 'Click the display to focus. Use pointer, wheel, and keyboard input to control the remote browser.' : 'You can view the shared browser. Only the assigned controller can send input.'}
                {identityUnavailable ? ' Controller identity could not be checked, so input is disabled.' : ''}
              </p>
              <div ref={videoContainerRef} style={videoFrameStyle}>
                <SharedBrowserInputSurface
                  handle={nekoHandle}
                  controllerAuthorized={isAssignedController && !identityUnavailable}
                  connectionStatus={connectionStatus}
                  describedBy="shared-browser-input-help"
                />
              </div>
              <p className="fine-print" role="status" aria-live="polite">
                {connectionStatus === 'connected' ? 'Shared browser connected.' : connectionStatus === 'connecting' ? 'Connecting to the shared browser…' : 'Shared browser connection is closed. Try reconnecting.'}
              </p>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <p>No shared browser session is active.</p>
          {isOwner ? (
            <button className="button-primary" type="button" onClick={() => void start()} disabled={busy !== null}>
              {busy === 'start' ? 'Starting…' : 'Start shared browser'}
            </button>
          ) : null}
        </>
      )}

      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {notice ? <p className="form-message" role="status">{notice}</p> : null}
    </section>
  );
}
