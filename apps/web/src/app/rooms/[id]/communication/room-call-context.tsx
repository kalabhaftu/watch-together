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
};

export type ConnectedCallState = {
  pushToTalk: PushToTalk;
  camera: CameraControls;
  screen: ScreenControls;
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
  const [hostPresent, setHostPresent] = useState(false);
  if (!storeRef.current) storeRef.current = new ConnectedCallStore();
  const store = storeRef.current;
  const room = isActive ? audio.room ?? null : null;
  joinRef.current = audio.join;
  leaveRef.current = audio.leave;

  useEffect(() => {
    if (isOwner) {
      setHostPresent(false);
      return;
    }
    if (!UUID_PATTERN.test(roomId)) return;
    let disposed = false;
    let inFlight = false;
    let missingPolls = 0;
    let membershipRetryAt = 0;
    let membershipRetryDelayMs = 15_000;
    let membershipUnavailableNotified = false;
    const poll = async () => {
      if (disposed || inFlight || document.visibilityState !== 'visible' || Date.now() < membershipRetryAt) return;
      inFlight = true;
      try {
        const payload = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/call-state`, 'GET');
        const state = readRoomCallState(payload);
        if (disposed || !state) return;
        membershipRetryAt = 0;
        membershipRetryDelayMs = 15_000;
        membershipUnavailableNotified = false;
        if (!state.available) return;
        if (state.hostPresent) {
          missingPolls = 0;
          setHostPresent(true);
        } else {
          missingPolls += 1;
          if (missingPolls >= 2) setHostPresent(false);
        }
      } catch (error) {
        if (error instanceof RoomRequestError && error.status === 404) {
          membershipRetryAt = Date.now() + membershipRetryDelayMs;
          membershipRetryDelayMs = Math.min(membershipRetryDelayMs * 2, 60_000);
          if (!membershipUnavailableNotified) {
            membershipUnavailableNotified = true;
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
      // Auto-join is listening-only; microphone access remains an explicit action.
      void joinRef.current({ withMicrophone: false });
    }, retryDelayMs);
    return () => window.clearTimeout(retry);
  }, [audio.state, hostPresent, isOwner]);

  const leaveCall = () => {
    if (!isOwner && hostPresent) {
      autoJoinSuppressedRef.current = true;
      autoJoinAttemptsRef.current = 0;
    }
    audio.leave();
  };
  const contextAudio = { ...audio, leave: leaveCall };

  return (
    <RoomCallContext.Provider value={{ audio: contextAudio, participantVolumes, isActive, isJoining, isOwner }}>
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
  const pushToTalk = useRoomPushToTalk({
    disabled: audio.state === 'reconnecting',
    setMicrophoneMuted: audio.setMicrophoneMuted,
  });

  useLayoutEffect(() => {
    store.set({ pushToTalk, camera, screen, accountQualityReady: quality.ready });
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
