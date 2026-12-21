'use client';

import { Message01Icon, PlayIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { readGuestRoom } from '../../../../../../packages/contracts/room-guest';
import { roomRequest, RoomRequestError } from '../../room-request';
import { GuestAccountPrompt } from './guest-account-prompt';
import { GuestRoomYouTube } from './guest-room-youtube';
import { GuestRoomVideo } from './guest-room-video';
import styles from './guest-room.module.css';

export function GuestRoom({ roomId }: { roomId: string }) {
  const [state, setState] = useState<ReturnType<typeof readGuestRoom>>(null);
  const [failure, setFailure] = useState('');
  const [sourceApproved, approveSource] = useState<string | null>(null);
  const [promptOpen, setPromptOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const clockOffset = useRef(0);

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
        setState(result);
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
      <header className={styles.header}>
        <Link href="/" aria-label="Watch home">
          <img src="/mark.svg" width={32} height={32} alt="" />
        </Link>
        <h1>{state?.room.name ?? 'Watch room'}</h1>
        <span>Guest</span>
      </header>
      <section className={styles.stage} aria-label="Room playback">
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
          <GuestRoomYouTube key={state.youTubeVideoId} roomId={roomId} videoId={state.youTubeVideoId} snapshot={playback} offset={clockOffset.current} />
        ) : url && playback && sourceApproved === url ? (
          <GuestRoomVideo key={url} snapshot={playback} url={url} offset={clockOffset.current} />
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
      <section className={styles.accountBar} aria-label="Account features">
        <div>
          <h2>Chat, calls and screen sharing</h2>
          <p>Continue with a guest account or sign in to use them. Your invite-link viewing stays open if you cancel.</p>
        </div>
        <button className="button-secondary" type="button" onClick={() => setPromptOpen(true)}>
          <HugeiconsIcon icon={Message01Icon} size={18} aria-hidden /> Use room features
        </button>
      </section>
      {promptOpen ? <GuestAccountPrompt roomId={roomId} onClose={() => setPromptOpen(false)} /> : null}
    </>
  );
}
