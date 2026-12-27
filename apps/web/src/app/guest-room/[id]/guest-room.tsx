'use client';

import { Message01Icon, PlayIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readGuestRoom } from '../../../../../../packages/contracts/room-guest';
import { readPlaybackResponse } from '../../../../../../packages/contracts/room-playback';
import { roomRequest, RoomRequestError } from '../../room-request';
import { requestPlaybackCommand } from '../../room-playback-request';
import { GuestRoomTour, GuestRoomTourReplay } from '../../tours/product-tour';
import { GuestAccountPrompt } from './guest-account-prompt';
import { GuestRoomYouTube } from './guest-room-youtube';
import { GuestRoomVideo } from './guest-room-video';
import type { GuestControlIntent } from './guest-playback-controls';
import styles from './guest-room.module.css';

export function GuestRoom({ roomId }: { roomId: string }) {
  const [state, setState] = useState<ReturnType<typeof readGuestRoom>>(null);
  const [failure, setFailure] = useState('');
  const [sourceApproved, approveSource] = useState<string | null>(null);
  const [promptOpen, setPromptOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const clockOffset = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const sending = useRef(false);
  const [controlBusy, setControlBusy] = useState(false);
  const [controlError, setControlError] = useState('');

  const sendCommand = useCallback((command: GuestControlIntent) => {
    const current = stateRef.current;
    if (!current?.canControlPlayback || !current.playback || sending.current) return;
    sending.current = true;
    setControlBusy(true);
    setControlError('');
    const sentAt = Date.now();
    void requestPlaybackCommand('/api/room-guest/' + roomId + '/playback/command', {
      ...command, expectedRevision: current.playback.revision,
    }).then((data) => {
      const response = readPlaybackResponse(data, roomId);
      if (!response?.playback) throw new Error('Unexpected playback response.');
      clockOffset.current = Date.parse(response.serverTime) - (sentAt + Date.now()) / 2;
      setState((previous) => previous && response.playback &&
        response.playback.revision >= (previous.playback?.revision ?? 0)
        ? { ...previous, ...response } : previous);
    }).catch((error: unknown) => {
      setControlError(error instanceof Error ? error.message : 'Could not update playback.');
    }).finally(() => {
      sending.current = false;
      setControlBusy(false);
    });
  }, [roomId]);

  useEffect(() => {
    if (!controlError) return;
    const timer = window.setTimeout(() => setControlError(''), 5000);
    return () => window.clearTimeout(timer);
  }, [controlError]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      const sentAt = Date.now();
      try {
        const result = readGuestRoom(await roomRequest('/api/room-guest/' + roomId, 'GET'), roomId);
        if (!result) throw new Error('Unexpected guest room response');
        if (!active) return;
        clockOffset.current = Date.parse(result.serverTime) - (sentAt + Date.now()) / 2;
        setState((previous) => previous?.playback && result.playback &&
          previous.playback.revision > result.playback.revision
          ? { ...result, playback: previous.playback } : result);
        setFailure('');
        timer = setTimeout(() => void refresh(), 2500);
      } catch (error) {
        if (!active) return;
        setState(null);
        approveSource(null);
        if (error instanceof RoomRequestError && error.status === 401) {
          setFailure('Your guest access expired. Ask the host for a new invite.');
        } else {
          setFailure('Could not connect to the room.');
        }
      }
    }
    void refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [retry, roomId]);

  const playback = state?.playback;
  const url = playback?.source.kind === 'url' ? playback.source.url : null;

  return (
    <>
      {state && <GuestRoomTour />}
      <header className={styles.header}>
        <Link href="/" aria-label="Watch home">
          <img src="/mark.svg" width={32} height={32} alt="" />
        </Link>
        <h1>{state?.room.name ?? 'Watch room'}</h1>
        <span>Guest</span>
      </header>
      <section className={styles.stage} aria-label="Room playback" data-tour-guest-stage>
        {failure ? (
          <div className={styles.card}>
            <p role="alert">{failure}</p>
            <button
              className="button-secondary"
              type="button"
              onClick={() => {
                setFailure('');
                setRetry((n) => n + 1);
              }}
            >
              Try again
            </button>
          </div>
        ) : playback && state?.youTubeVideoId ? (
          <GuestRoomYouTube key={state.youTubeVideoId} roomId={roomId} videoId={state.youTubeVideoId} snapshot={playback} offset={clockOffset.current}
            canControl={state.canControlPlayback} busy={controlBusy} onCommand={sendCommand} />
        ) : url && playback && sourceApproved === url ? (
          <GuestRoomVideo key={url} snapshot={playback} url={url} offset={clockOffset.current}
            canControl={state?.canControlPlayback ?? false} busy={controlBusy} onCommand={sendCommand} />
        ) : (
          <div className={styles.card}>
            {!state ? (
              <p role="status">Connecting to room…</p>
            ) : url ? (
              <>
                <h2>{playback?.title}</h2>
                <button className="button-primary" type="button" onClick={() => approveSource(url)}>
                  <HugeiconsIcon icon={PlayIcon} size={18} aria-hidden /> Watch video
                </button>
              </>
            ) : (
              <div className={styles.cardCopy}>
                <p>
                  {state.sourceUnavailable
                    ? 'This source is available to signed-in room members.'
                    : 'Waiting for the host to choose a video.'}
                </p>
                {state.sourceUnavailable ? (
                  <button className="button-secondary" type="button" onClick={() => setPromptOpen(true)}>
                    Continue with an account
                  </button>
                ) : null}
              </div>
            )}
          </div>
        )}
      </section>
      {controlError && <p role="alert">{controlError}</p>}
      <section className={styles.accountBar} aria-label="Account features" data-tour-guest-account>
        <div>
          <h2>Chat, calls and screen sharing</h2>
          <p>Continue with a guest account or sign in to use them. Your invite-link viewing stays open if you cancel.</p>
        </div>
        <button className="button-secondary" type="button" onClick={() => setPromptOpen(true)}>
          <HugeiconsIcon icon={Message01Icon} size={18} aria-hidden /> Use room features
        </button>
        <GuestRoomTourReplay />
      </section>
      {promptOpen ? <GuestAccountPrompt roomId={roomId} onClose={() => setPromptOpen(false)} /> : null}
    </>
  );
}
