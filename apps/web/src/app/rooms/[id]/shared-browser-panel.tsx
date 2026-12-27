'use client';
import { ThemeSelect } from '../../ui/theme-select';


import { BrowserIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { authRequest, readPublicUser } from '../../auth-client';
import type { RoomMember } from '../../room-contracts';
import {
  SharedBrowserRequestError,
  joinSharedBrowserSession,
  loadSharedBrowserSession,
  stopSharedBrowserSession,
  updateSharedBrowserController,
} from './shared-browser-client';
import {
  mountSharedBrowserNeko,
  type SharedBrowserNekoHandle,
  type SharedBrowserNekoStatus,
  type SharedBrowserMediaStatus,
} from './shared-browser-neko-adapter';
import { SharedBrowserInputSurface } from './shared-browser-input-surface';
import { SharedBrowserNavigation } from './shared-browser-navigation';
import { SharedBrowserAudioControl } from './shared-browser-audio-control';
import { SharedBrowserScreenPicker, screenPresetForChoice, type SharedBrowserScreenChoice } from './shared-browser-screen-picker';
import { useSharedBrowserStartRequest } from './use-shared-browser-start-request';
import { useAutoDismiss } from './use-auto-dismiss';
import { useSharedBrowserRequestCoordinator } from './use-shared-browser-request-coordinator';
import { useSharedBrowserCredentialRenewal } from './use-shared-browser-credential-renewal';
import styles from './shared-browser-panel.module.css';
import type {
  SharedBrowserJoinResponse,
  SharedBrowserSession,
} from '../../../../../../packages/contracts/shared-browser';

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
  const [screenChoice, setScreenChoice] = useState<SharedBrowserScreenChoice>('default');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [identityUnavailable, setIdentityUnavailable] = useState(false);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState<BusyAction>(null);
  const [error, setError] = useState('');
  const [availabilityError, setAvailabilityError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoDismiss(error, () => setError(''), 8_000);
  useAutoDismiss(notice, () => setNotice(''), 8_000);
  const [joinCredential, setJoinCredential] = useState<SharedBrowserJoinResponse | null>(null);
  const [nekoHandle, setNekoHandle] = useState<SharedBrowserNekoHandle | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<SharedBrowserNekoStatus>('disconnected');
  const [mediaStatus, setMediaStatus] = useState<SharedBrowserMediaStatus>('waiting');
  const [navigationBusy, setNavigationBusy] = useState(false);
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const controllerAuthorizedRef = useRef(false);
  const requests = useSharedBrowserRequestCoordinator();
  const startRequest = useSharedBrowserStartRequest(roomId);
  const roomGenerationRef = useRef(0);
  const sessionRef = useRef<SharedBrowserSession | null>(null);

  useSharedBrowserCredentialRenewal({
    roomId, session, userId: currentUserId, credential: joinCredential,
    setCredential: setJoinCredential, setError,
  });

  const isAssignedController = Boolean(
    session && currentUserId && session.controllerUserId?.toLowerCase() === currentUserId.toLowerCase(),
  );
  controllerAuthorizedRef.current = isAssignedController;
  sessionRef.current = session;

  const refresh = useCallback(
    async (silent = false) => {
      const requestVersion = requests.beginRefresh(silent);
      if (requestVersion === null) return;
      if (!silent) {
        setError('');
        setChecking(true);
      }
      try {
        const response = await loadSharedBrowserSession(roomId);
        if (!requests.isCurrent(requestVersion)) return;
        setAvailabilityError('');
        if (response === null) {
          setAvailability('disabled');
          setSession(null);
          setJoinCredential(null);
          return;
        }
        setAvailability('ready');
        setSession(response.session);
        if (response.session) startRequest.clear();
        setError('');
        const previous = sessionRef.current;
        if (!response.session || response.session.status !== 'running' || previous?.id !== response.session.id) {
          setJoinCredential(null);
        }
      } catch (cause) {
        if (!requests.isCurrent(requestVersion)) return;
        const message = errorMessage(cause, 'Could not load the shared browser.');
        if (!sessionRef.current) {
          setAvailability('unavailable');
          const status = cause instanceof SharedBrowserRequestError && cause.status > 0 ? ` (HTTP ${cause.status})` : '';
          setAvailabilityError(`${message}${status}`);
        } else setError(message);
      } finally {
        if (requests.isCurrent(requestVersion)) {
          requests.finishRefresh(requestVersion);
          if (!silent) setChecking(false);
        }
      }
    },
    [roomId, requests, startRequest.clear],
  );

  useEffect(() => {
    roomGenerationRef.current += 1;
    requests.reset();
    startRequest.clear();
    setAvailability('loading');
    setBusy(null);
    setChecking(false);
    setSession(null);
    setCurrentUserId(null);
    setIdentityUnavailable(false);
    setAvailabilityError('');
    setJoinCredential(null);
  }, [roomId, requests, startRequest.clear]);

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
    return () => {
      disposed = true;
    };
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
    let unsubscribeMedia = () => {};
    setConnectionStatus('connecting');
    setMediaStatus('waiting');
    void mountSharedBrowserNeko({
      container: videoContainerRef.current,
      join: joinCredential,
      isAuthorizedController: () => controllerAuthorizedRef.current,
      signal: abort.signal,
    })
      .then((mounted) => {
        if (abort.signal.aborted) {
          mounted.dispose();
          return;
        }
        handle = mounted;
        setNekoHandle(mounted);
        unsubscribe = mounted.subscribe((status) => setConnectionStatus(status));
        unsubscribeMedia = mounted.subscribeMedia(setMediaStatus);
      })
      .catch((cause) => {
        if (!abort.signal.aborted) {
          setConnectionStatus('disconnected');
          setError(errorMessage(cause, 'Could not connect to the shared browser. Try joining again.'));
        }
      });
    return () => {
      abort.abort();
      unsubscribe();
      unsubscribeMedia();
      handle?.dispose();
      setNekoHandle((current) => (current === handle ? null : current));
      setConnectionStatus('disconnected');
      setMediaStatus('waiting');
    };
  }, [joinCredential]);

  function beginMutation(action: Exclude<BusyAction, 'join' | null>) {
    const version = requests.beginMutation();
    if (version === null) return null;
    setBusy(action);
    setChecking(false);
    setError('');
    setNotice('');
    return version;
  }

  function finishMutation(version: number) {
    if (!requests.isCurrent(version)) return;
    requests.finishMutation(version);
    setBusy(null);
  }

  const start = async () => {
    if (availability !== 'ready' || checking || !isOwner || busy) return;
    const version = beginMutation('start');
    if (version === null) return;
    try {
      const started = await startRequest.start(screenPresetForChoice(screenChoice));
      if (!requests.isCurrent(version)) return;
      if (started.status === 'failed' || started.status === 'ended') {
        setSession(null);
        setError('The previous browser start did not complete. You can try starting it again.');
        return;
      }
      setSession(started);
      setAvailability('ready');
      setNotice(started.status === 'running' ? 'The shared browser is ready to join.' : 'The shared browser is starting.');
    } catch (cause) {
      if (!requests.isCurrent(version)) return;
      setError(errorMessage(cause, 'Could not start the virtual browser. Check availability again.'));
    } finally {
      finishMutation(version);
    }
  };

  const join = async () => {
    if (!session || session.status !== 'running' || busy) return;
    const generation = roomGenerationRef.current;
    setBusy('join');
    setError('');
    setNotice('');
    setJoinCredential(null);
    try {
      const credential = await joinSharedBrowserSession(roomId, session.id);
      if (generation !== roomGenerationRef.current || sessionRef.current?.id !== session.id || sessionRef.current.status !== 'running') return;
      setJoinCredential(credential);
      setNotice('Connecting to the shared browser…');
    } catch (cause) {
      if (generation !== roomGenerationRef.current) return;
      setError(errorMessage(cause, 'Could not join the shared browser. Refresh and try again.'));
    } finally {
      if (generation === roomGenerationRef.current) setBusy(null);
    }
  };

  const changeController = async (value: string) => {
    if (!session || !isOwner || busy) return;
    const targetUserId = value === 'none' ? null : value;
    if (
      targetUserId !== null &&
      ![ownerId, ...members.map((member) => member.userId)].some(
        (id) => id.toLowerCase() === targetUserId.toLowerCase(),
      )
    ) {
      setError('Choose a current room member.');
      return;
    }
    const version = beginMutation('controller');
    if (version === null) return;
    try {
      const updated = await updateSharedBrowserController(roomId, session, targetUserId);
      if (!requests.isCurrent(version)) return;
      setSession(updated);
      setNotice(
        targetUserId === null ? 'Control is disabled. Everyone can view.' : 'The controller assignment was updated.',
      );
    } catch (cause) {
      if (!requests.isCurrent(version)) return;
      setError(errorMessage(cause, 'Could not update the controller. Refresh and try again.'));
    } finally {
      finishMutation(version);
    }
  };

  const stop = async () => {
    if (!session || !isOwner || busy) return;
    const version = beginMutation('stop');
    if (version === null) return;
    try {
      await stopSharedBrowserSession(roomId, session.id);
      if (!requests.isCurrent(version)) return;
      setSession(null);
      setJoinCredential(null);
      setNotice('The shared browser was stopped.');
    } catch (cause) {
      if (!requests.isCurrent(version)) return;
      setError(errorMessage(cause, 'Could not stop the shared browser. Try again.'));
    } finally {
      finishMutation(version);
    }
  };

  const status =
    checking || availability === 'loading'
      ? 'Checking…'
      : availability !== 'ready'
        ? 'Unavailable'
        : session
          ? session.status
          : 'Ready';
  const selectedController = session?.controllerUserId?.toLowerCase() ?? 'none';
  const controllerMembers = members.filter((member) => member.userId.toLowerCase() !== ownerId.toLowerCase());
  const inputEnabled = isAssignedController && connectionStatus === 'connected' && mediaStatus === 'playing' && Boolean(nekoHandle?.input);

  return (
    <section className={styles.card} aria-label="Virtual browser">
      <header className={styles.header}>
        <HugeiconsIcon icon={BrowserIcon} size={19} aria-hidden />
        <h3>Virtual browser</h3>
        <span className={styles.status} role="status">
          {status}
        </span>
      </header>
      <div className={styles.panel}>
        {availability === 'loading' ? (
          <p>Checking availability…</p>
        ) : availability !== 'ready' ? (
          <div className={styles.availability}>
            {availability === 'disabled' ? (
              <p>Virtual browsing isn’t available in this room.</p>
            ) : (
              <p className={styles.error} role="alert">
                {availabilityError || 'Could not reach the virtual browser.'}
              </p>
            )}
            <button className="button-secondary" type="button" disabled={checking} onClick={() => void refresh()}>
              {checking ? 'Checking…' : 'Check again'}
            </button>
          </div>
        ) : (
          <>
            {session ? (
              <>
                <p role="status" aria-live="polite">
                  Session status: {session.status}
                  {session.controllerUserId
                    ? ` · Controller: ${controllerMembers.find((member) => member.userId.toLowerCase() === session.controllerUserId?.toLowerCase())?.displayName ?? (session.controllerUserId.toLowerCase() === ownerId.toLowerCase() ? 'room owner' : 'assigned member')}`
                    : ' · View only'}
                </p>
                {isOwner ? (
                  <div className={styles.controllerPicker}>
                    <label htmlFor="shared-browser-controller">Who can control this browser?</label>
                    <ThemeSelect
                      id="shared-browser-controller"
                      value={selectedController}
                      onChange={(event) => void changeController(event.currentTarget.value)}
                      disabled={session.status !== 'running' || busy !== null}
                    >
                      <option value="none">No one (view only)</option>
                      <option value={ownerId.toLowerCase()}>Room owner</option>
                      {controllerMembers.map((member) => (
                        <option key={member.userId} value={member.userId.toLowerCase()}>
                          {member.displayName} (@{member.username})
                        </option>
                      ))}
                    </ThemeSelect>
                  </div>
                ) : null}

                {session.status === 'running' ? (
                  <div className="room-actions">
                    <button
                      className="button-primary"
                      type="button"
                      onClick={() => void join()}
                      disabled={busy !== null}
                    >
                      {busy === 'join' ? 'Joining…' : joinCredential ? 'Reconnect' : 'Join browser'}
                    </button>
                    {isOwner ? (
                      <button
                        className="button-secondary"
                        type="button"
                        onClick={() => void stop()}
                        disabled={busy !== null}
                      >
                        {busy === 'stop' ? 'Stopping…' : 'Stop browser'}
                      </button>
                    ) : null}
                  </div>
                ) : isOwner ? (
                  <button
                    className="button-secondary"
                    type="button"
                    onClick={() => void stop()}
                    disabled={busy !== null}
                  >
                    {busy === 'stop' ? 'Stopping…' : session.status === 'stopping' ? 'Retry stop' : 'Stop browser'}
                  </button>
                ) : null}

                {joinCredential ? (
                  <div className={styles.stage}>
                    {inputEnabled && nekoHandle?.input ? (
                      <SharedBrowserNavigation input={nekoHandle.input} onBusyChange={setNavigationBusy} />
                    ) : null}
                    <p id="shared-browser-input-help" className="fine-print">
                      {navigationBusy
                        ? 'Sending navigation input…'
                        : inputEnabled
                        ? 'Click the display to focus. Use pointer, wheel, and keyboard input to control the remote browser.'
                        : 'You can view the shared browser. Only the assigned controller can send input.'}
                      {identityUnavailable ? ' Controller identity could not be checked, so input is disabled.' : ''}
                    </p>
                    <div ref={videoContainerRef} style={videoFrameStyle}>
                      <SharedBrowserInputSurface
                        handle={nekoHandle}
                        controllerAuthorized={isAssignedController && !identityUnavailable && !navigationBusy && mediaStatus === 'playing'}
                        connectionStatus={connectionStatus}
                        describedBy="shared-browser-input-help"
                      />
                    </div>
                    {nekoHandle && connectionStatus === 'connected' ? <SharedBrowserAudioControl handle={nekoHandle} /> : null}
                    <p className="fine-print" role="status" aria-live="polite">
                      {mediaStatus === 'failed'
                        ? 'The WebRTC video connection failed. Check your network or try a WebRTC-enabled browser, then reconnect.'
                        : connectionStatus === 'connected' && mediaStatus === 'stalled'
                        ? 'The connection is open, but no video is playing.'
                        : connectionStatus === 'connected' && mediaStatus === 'playing'
                        ? 'Shared browser video is playing.'
                        : connectionStatus === 'connected'
                        ? 'Connected. Waiting for browser video…'
                        : connectionStatus === 'connecting'
                          ? 'Connecting to the shared browser…'
                          : 'Shared browser connection is closed. Try reconnecting.'}
                    </p>
                    {nekoHandle && connectionStatus === 'connected' && mediaStatus === 'stalled' ? (
                      <button
                        className="button-secondary"
                        type="button"
                        onClick={() => {
                          void nekoHandle.retryPlayback().then((played) => {
                            if (!played) setNotice('Video could not start. Try reconnecting to the browser.');
                          });
                        }}
                      >
                        Retry video playback
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : (
              <div className={styles.availability}>
                {isOwner ? (
                  <SharedBrowserScreenPicker
                    value={screenChoice}
                    onChange={setScreenChoice}
                    disabled={checking || busy !== null}
                  />
                ) : null}
                {isOwner ? (
                  <button
                    className="button-primary"
                    type="button"
                    onClick={() => void start()}
                    disabled={checking || busy !== null}
                  >
                    {busy === 'start' ? 'Starting…' : 'Start virtual browser'}
                  </button>
                ) : (
                  <p>Only the room owner can start a browser.</p>
                )}
              </div>
            )}
            <button
              className={styles.refresh}
              type="button"
              disabled={checking || busy !== null}
              onClick={() => void refresh()}
            >
              {checking ? 'Checking…' : 'Refresh status'}
            </button>
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
            {notice ? (
              <p className="form-message" role="status">
                {notice}
              </p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
