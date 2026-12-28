'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { readGuestRoom } from '../../../../../../packages/contracts/room-guest';
import { readPlaybackResponse } from '../../../../../../packages/contracts/room-playback';
import { roomRequest, RoomRequestError } from '../../room-request';
import { requestPlaybackCommand } from '../../room-playback-request';
import { createPlaybackClockEstimate, recordPlaybackClockRequest } from '../../rooms/[id]/playback-clock-estimate';
import { playbackNowMs } from '../../rooms/[id]/playback-sync-clock';
import type { GuestControlIntent } from './guest-playback-controls';

type GuestRoomState = NonNullable<ReturnType<typeof readGuestRoom>>;
const POLL_MS = 2_500;
const MAX_RETRY_MS = 30_000;
const MAX_DISCONNECTED_MS = 60_000;

function accessEnded(error: unknown): boolean {
  return error instanceof RoomRequestError && error.status >= 400 && error.status < 500 &&
    error.status !== 408 && error.status !== 429;
}

export function useGuestRoomState(roomId: string) {
  const [state, setState] = useState<GuestRoomState | null>(null);
  const [failure, setFailure] = useState('');
  const [reconnecting, setReconnecting] = useState(false);
  const [retry, setRetry] = useState(0);
  const [controlBusy, setControlBusy] = useState(false);
  const [controlError, setControlError] = useState('');
  const stateRef = useRef(state);
  stateRef.current = state;
  const clock = useRef(createPlaybackClockEstimate());
  const generation = useRef(0);
  const previousRoom = useRef(roomId);
  const sending = useRef(false);

  useEffect(() => {
    if (!controlError) return;
    const timer = window.setTimeout(() => setControlError(''), 5_000);
    return () => window.clearTimeout(timer);
  }, [controlError]);

  useEffect(() => {
    const currentGeneration = ++generation.current;
    let active = true;
    let inFlight = false;
    let ended = false;
    let failures = 0;
    let disconnectedAt: number | null = null;
    let timer: number | undefined;
    if (previousRoom.current !== roomId) {
      previousRoom.current = roomId;
      clock.current = createPlaybackClockEstimate();
      setState(null);
      setControlError('');
    }
    setFailure('');
    setReconnecting(false);
    setControlBusy(false);
    async function refresh() {
      if (!active || inFlight || ended) return;
      window.clearTimeout(timer);
      inFlight = true;
      const sentAt = playbackNowMs();
      try {
        const result = readGuestRoom(await roomRequest('/api/room-guest/' + roomId, 'GET'), roomId);
        if (!result) throw new Error('Unexpected guest room response.');
        if (!active || generation.current !== currentGeneration) return;
        clock.current = recordPlaybackClockRequest(clock.current, result.serverTime, sentAt, playbackNowMs());
        setState((previous) => previous?.playback && result.playback &&
          previous.playback.revision > result.playback.revision
          ? { ...result, playback: previous.playback } : result);
        failures = 0;
        disconnectedAt = null;
        setReconnecting(false);
      } catch (error: unknown) {
        if (!active) return;
        if (accessEnded(error)) {
          ended = true;
          setState(null);
          setControlBusy(false);
          sending.current = false;
          generation.current += 1;
          setReconnecting(false);
          setFailure(error instanceof RoomRequestError && error.status === 401
            ? 'Your guest access expired. Ask the host for a new invitation.'
            : 'This guest room is no longer available. Ask the host for access.');
          return;
        }
        failures += 1;
        disconnectedAt ??= playbackNowMs();
        // Stop showing cached room media when access cannot be revalidated for a prolonged period.
        if (playbackNowMs() - disconnectedAt >= MAX_DISCONNECTED_MS) setState(null);
        setReconnecting(true);
      } finally {
        inFlight = false;
      }
      if (active) timer = window.setTimeout(() => void refresh(),
        failures ? Math.min(MAX_RETRY_MS, POLL_MS * 2 ** Math.min(failures - 1, 4)) : POLL_MS);
    }
    const onOnline = () => { void refresh(); };
    window.addEventListener('online', onOnline);
    void refresh();
    return () => {
      active = false;
      generation.current += 1;
      sending.current = false;
      window.clearTimeout(timer);
      window.removeEventListener('online', onOnline);
    };
  }, [retry, roomId]);

  const sendCommand = useCallback((command: GuestControlIntent) => {
    const current = stateRef.current;
    if (!current?.canControlPlayback || !current.playback || sending.current || reconnecting) return;
    const currentGeneration = generation.current;
    sending.current = true;
    setControlBusy(true);
    setControlError('');
    const sentAt = playbackNowMs();
    void requestPlaybackCommand('/api/room-guest/' + roomId + '/playback/command', {
      ...command, expectedRevision: current.playback.revision,
    }).then((data) => {
      const response = readPlaybackResponse(data, roomId);
      if (!response?.playback) throw new Error('Unexpected playback response.');
      if (generation.current !== currentGeneration) return;
      clock.current = recordPlaybackClockRequest(clock.current, response.serverTime, sentAt, playbackNowMs());
      setState((previous) => previous && response.playback &&
        response.playback.revision >= (previous.playback?.revision ?? 0)
        ? { ...previous, ...response } : previous);
    }).catch((error: unknown) => {
      if (generation.current === currentGeneration) {
        setControlError(error instanceof Error ? error.message : 'Could not update playback.');
      }
    }).finally(() => {
      if (generation.current !== currentGeneration) return;
      sending.current = false;
      setControlBusy(false);
    });
  }, [reconnecting, roomId]);

  return { state, failure, reconnecting, retry: () => setRetry((value) => value + 1),
    offset: clock.current.offsetMs, controlBusy, controlError, sendCommand };
}
