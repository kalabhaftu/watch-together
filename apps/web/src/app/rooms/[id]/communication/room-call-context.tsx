'use client';

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { Room } from 'livekit-client';
import { readRoomCallState } from '../../../../../../../packages/contracts/room-call';
import { roomRequest, RoomRequestError } from '../../../room-request';
import { useAccountDataSaverPreference } from '../../../media-playback/use-account-data-saver-preference';
import { useRoomAudio } from './use-room-audio';
import { useRoomParticipantVolumes } from './use-room-participant-volumes';
import { useRoomPushToTalk } from './use-room-push-to-talk';
import { useRoomCameraControls } from './room-camera-controls';
import { useRoomScreenShareControls } from './room-screen-share-controls';
import { useRoomAudioPriority } from './use-room-audio-priority';
import { useRoomMicrophoneLevel } from './use-room-microphone-level';

type RoomAudio = ReturnType<typeof useRoomAudio>;
type ParticipantVolumes = ReturnType<typeof useRoomParticipantVolumes>;
type PushToTalk = ReturnType<typeof useRoomPushToTalk>;
type CameraControls = ReturnType<typeof useRoomCameraControls>;
type ScreenControls = ReturnType<typeof useRoomScreenShareControls>;

export type RoomCallState = {
  audio: RoomAudio;
  participantVolumes: ParticipantVolumes;
  isActive: boolean;
  isJoining: boolean;
  isOwner: boolean;
  pictureInPictureKey: string | null;
  togglePictureInPicture(key: string): void;
  closePictureInPicture(): void;
};

export type ConnectedCallState = {
  pushToTalk: PushToTalk;
  microphoneLevel: ReturnType<typeof useRoomMicrophoneLevel>;
  camera: CameraControls;
  screen: ScreenControls;
  audioPriority: ReturnType<typeof useRoomAudioPriority>;
  accountQualityReady: boolean;
};

type Listener = () => void;

class ConnectedCallStore {
  private state: ConnectedCallState | null = null;
  private readonly listeners = new Set<Listener>();

  getSnapshot = () => this.state;

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  set(state: ConnectedCallState | null) {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}

const RoomCallContext = createContext<RoomCallState | null>(null);
const ConnectedCallStoreContext = createContext<ConnectedCallStore | null>(null);

const fallbackSubscribe = () => () => {};
const fallbackSnapshot = () => null;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RESTORED_CALL_PREFIX = 'watch:room-call:';
const activeRoomCallMounts = new Map<string, number>();

type RestoredCallSession = {
  role: 'owner' | 'member';
  withMicrophone: boolean;
};

function restoredCallKey(roomId: string): string {
  return `${RESTORED_CALL_PREFIX}${roomId}`;
}

function readRestoredCall(roomId: string, role: RestoredCallSession['role']): RestoredCallSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(restoredCallKey(roomId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const value = parsed as Record<string, unknown>;
    if (value.role !== role || typeof value.withMicrophone !== 'boolean') return null;
    return { role, withMicrophone: value.withMicrophone };
  } catch {
    return null;
  }
}

function storeRestoredCall(roomId: string, session: RestoredCallSession): void {
  try {
    window.sessionStorage.setItem(restoredCallKey(roomId), JSON.stringify(session));
  } catch {
    // Storage may be unavailable in private or restricted browsing contexts.
  }
}

function clearRestoredCall(roomId: string): void {
  try {
    window.sessionStorage.removeItem(restoredCallKey(roomId));
  } catch {
    // Storage may be unavailable in private or restricted browsing contexts.
  }
}

export function RoomCallProvider({
  roomId,
  isOwner,
  children,
}: {
  roomId: string;
  isOwner: boolean;
  children: ReactNode;
}) {
  const audio = useRoomAudio(roomId);
  const participantVolumes = useRoomParticipantVolumes(roomId);
  const isActive = audio.state === 'connected' || audio.state === 'reconnecting';
  const isJoining = audio.state === 'joining';
  const storeRef = useRef<ConnectedCallStore | null>(null);
  const joinRef = useRef(audio.join);
  const leaveRef = useRef(audio.leave);
  const hostWasPresentRef = useRef(false);
  const autoJoinSuppressedRef = useRef(false);
  const autoJoinAttemptsRef = useRef(0);
  const ownerAutoJoinAttemptsRef = useRef(0);
  const [hostPresent, setHostPresent] = useState(false);
  const [pictureInPictureKey, setPictureInPictureKey] = useState<string | null>(null);
  const callRole: RestoredCallSession['role'] = isOwner ? 'owner' : 'member';
  const [restoredCall, setRestoredCall] = useState<RestoredCallSession | null>(
    () => readRestoredCall(roomId, callRole),
  );
  const restoredCallRef = useRef(restoredCall);
  if (!storeRef.current) storeRef.current = new ConnectedCallStore();
  const store = storeRef.current;
  const room = isActive ? audio.room ?? null : null;
  joinRef.current = audio.join;
  leaveRef.current = audio.leave;

  useEffect(() => {
    const key = restoredCallKey(roomId);
    activeRoomCallMounts.set(key, (activeRoomCallMounts.get(key) ?? 0) + 1);
    let pageUnloading = false;
    const onPageHide = () => {
      pageUnloading = true;
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      const remaining = (activeRoomCallMounts.get(key) ?? 1) - 1;
      if (remaining > 0) {
        activeRoomCallMounts.set(key, remaining);
        return;
      }
      activeRoomCallMounts.delete(key);
      if (pageUnloading) return;
      // Let a Strict Mode remount claim the key before clearing it.
      window.setTimeout(() => {
        if (!activeRoomCallMounts.has(key)) clearRestoredCall(roomId);
      }, 0);
    };
  }, [roomId]);

  useEffect(() => {
    if (audio.state !== 'connected' && audio.state !== 'reconnecting') return;
    const next: RestoredCallSession = { role: callRole, withMicrophone: !audio.muted };
    restoredCallRef.current = next;
    storeRestoredCall(roomId, next);
    setRestoredCall((current) => (
      current && current.role === next.role && current.withMicrophone === next.withMicrophone ? current : next
    ));
  }, [audio.muted, audio.state, callRole, roomId]);

  useEffect(() => {
    if (!isOwner) return;
    if (audio.state === 'connected' || audio.state === 'reconnecting') {
      ownerAutoJoinAttemptsRef.current = 0;
      return;
    }
    if (!restoredCall || audio.state === 'joining') return;
    if (audio.state !== 'idle' && audio.state !== 'disconnected' && audio.state !== 'error') return;
    const attempt = ownerAutoJoinAttemptsRef.current;
    const retryDelayMs = attempt === 0 ? 0 : Math.min(3_000 * 2 ** (attempt - 1), 30_000);
    const retry = window.setTimeout(() => {
      if (restoredCallRef.current?.role !== 'owner') return;
      ownerAutoJoinAttemptsRef.current += 1;
      void joinRef.current({ withMicrophone: restoredCallRef.current.withMicrophone });
    }, retryDelayMs);
    return () => window.clearTimeout(retry);
  }, [audio.state, isOwner, restoredCall]);

  useEffect(() => {
    if (isOwner) {
      setHostPresent(false);
      return;
    }
    if (!UUID_PATTERN.test(roomId)) return;
    let disposed = false;
    let inFlight = false;
    let missingPolls = 0;
    let retryAt = 0;
    let retryDelayMs = 15_000;
    let membershipUnavailableNotified = false;
    const poll = async () => {
      if (disposed || inFlight || document.visibilityState !== 'visible' || Date.now() < retryAt) return;
      inFlight = true;
      try {
        const payload = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/call-state`, 'GET');
        const state = readRoomCallState(payload);
        if (disposed || !state) return;
        retryAt = 0;
        retryDelayMs = 15_000;
        membershipUnavailableNotified = false;
        if (!state.available) {
          setHostPresent(false);
          return;
        }
        if (state.hostPresent) {
          missingPolls = 0;
          setHostPresent(true);
        } else {
          missingPolls += 1;
          if (missingPolls >= 2) setHostPresent(false);
        }
      } catch (error) {
        if (disposed) return;
        // A disconnected provider or rate limit must not produce a request
        // every three seconds indefinitely. Retain the last known state while
        // recovering from transient failures.
        retryAt = Date.now() + retryDelayMs;
        retryDelayMs = Math.min(retryDelayMs * 2, 60_000);
        if (error instanceof RoomRequestError && (error.status === 401 || error.status === 403 || error.status === 404)) {
          setHostPresent(false);
          if (!membershipUnavailableNotified) {
            membershipUnavailableNotified = true;
            // A member can join manually before a host has ever been observed.
            // Revoke that local connection too when access to this room is lost.
            hostWasPresentRef.current = false;
            autoJoinSuppressedRef.current = false;
            autoJoinAttemptsRef.current = 0;
            clearRestoredCall(roomId);
            restoredCallRef.current = null;
            setRestoredCall(null);
            leaveRef.current();
            window.dispatchEvent(new CustomEvent('watch:room-members-changed', { detail: roomId }));
          }
        }
        // Keep the last known call state when a background poll fails.
      } finally {
        inFlight = false;
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 3_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void poll();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isOwner, roomId]);

  useEffect(() => {
    if (isOwner) return;
    if (!hostPresent) {
      if (!hostWasPresentRef.current) return;
      hostWasPresentRef.current = false;
      autoJoinSuppressedRef.current = false;
      autoJoinAttemptsRef.current = 0;
      clearRestoredCall(roomId);
      restoredCallRef.current = null;
      setRestoredCall(null);
      if (audio.state === 'connected' || audio.state === 'reconnecting' || audio.state === 'joining') {
        leaveRef.current();
      }
      return;
    }

    if (!hostWasPresentRef.current) {
      hostWasPresentRef.current = true;
      autoJoinSuppressedRef.current = false;
      autoJoinAttemptsRef.current = 0;
    }

    if (autoJoinSuppressedRef.current) return;
    if (audio.state === 'connected' || audio.state === 'reconnecting') {
      autoJoinAttemptsRef.current = 0;
      return;
    }
    if (audio.state === 'joining') return;
    if (audio.state !== 'idle' && audio.state !== 'disconnected' && audio.state !== 'error') return;

    const retryDelayMs = autoJoinAttemptsRef.current === 0
      ? 0
      : Math.min(3_000 * 2 ** (autoJoinAttemptsRef.current - 1), 30_000);
    const retry = window.setTimeout(() => {
      if (!hostWasPresentRef.current || autoJoinSuppressedRef.current) return;
      autoJoinAttemptsRef.current += 1;
      // Listen-only unless this tab was already using its microphone before reload.
      void joinRef.current({ withMicrophone: restoredCallRef.current?.withMicrophone === true });
    }, retryDelayMs);
    return () => window.clearTimeout(retry);
  }, [audio.state, hostPresent, isOwner, roomId]);

  const leaveCall = () => {
    clearRestoredCall(roomId);
    restoredCallRef.current = null;
    setRestoredCall(null);
    ownerAutoJoinAttemptsRef.current = 0;
    autoJoinAttemptsRef.current = 0;
    if (!isOwner && hostPresent) {
      autoJoinSuppressedRef.current = true;
    }
    audio.leave();
  };
  const contextAudio = { ...audio, leave: leaveCall };
  const togglePictureInPicture = (key: string) => {
    setPictureInPictureKey((current) => (current === key ? null : key));
  };
  const closePictureInPicture = () => setPictureInPictureKey(null);

  return (
    <RoomCallContext.Provider
      value={{
        audio: contextAudio,
        participantVolumes,
        isActive,
        isJoining,
        isOwner,
        pictureInPictureKey,
        togglePictureInPicture,
        closePictureInPicture,
      }}
    >
      <ConnectedCallStoreContext.Provider value={store}>
        {children}
        {room ? <ConnectedCallBridge key={roomId} room={room} audio={audio} store={store} /> : null}
      </ConnectedCallStoreContext.Provider>
    </RoomCallContext.Provider>
  );
}

function ConnectedCallBridge({
  room,
  audio,
  store,
}: {
  room: Room;
  audio: RoomAudio;
  store: ConnectedCallStore;
}) {
  const quality = useAccountDataSaverPreference(true);
  const media = { room, accountQualityMode: quality.mode, accountQualityReady: quality.ready };
  const camera = useRoomCameraControls(media);
  const screen = useRoomScreenShareControls(media);
  const audioPriority = useRoomAudioPriority(room, camera.quality.estimate);
  const microphoneLevel = useRoomMicrophoneLevel(room);
  const pushToTalk = useRoomPushToTalk({
    disabled: audio.state === 'reconnecting',
    setMicrophoneMuted: audio.setMicrophoneMuted,
  });

  useLayoutEffect(() => {
    store.set({ pushToTalk, microphoneLevel, camera, screen, audioPriority, accountQualityReady: quality.ready });
  });

  useLayoutEffect(
    () => () => {
      store.set(null);
    },
    [store],
  );

  return null;
}

export function useRoomCall(): RoomCallState {
  const value = useContext(RoomCallContext);
  if (!value) throw new Error('useRoomCall must be used within RoomCallProvider');
  return value;
}

export function useConnectedCall(): ConnectedCallState | null {
  const store = useContext(ConnectedCallStoreContext);
  return useSyncExternalStore(
    store?.subscribe ?? fallbackSubscribe,
    store?.getSnapshot ?? fallbackSnapshot,
    fallbackSnapshot,
  );
}
