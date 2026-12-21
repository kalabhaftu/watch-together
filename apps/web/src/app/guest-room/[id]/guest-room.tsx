'use client';

import { PlayIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { readGuestRoom } from '../../../../../../packages/contracts/room-guest';
import { roomRequest, RoomRequestError } from '../../room-request';
import { GuestRoomVideo } from './guest-room-video';
import styles from './guest-room.module.css';

export function GuestRoom({ roomId }: { roomId: string }) {
  const [state, setState] = useState<ReturnType<typeof readGuestRoom>>(null);
  const [failure, setFailure] = useState('');
  const [sourceApproved, approveSource] = useState<string | null>(null);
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
            ) : state.youTubeVideoId ? (
              <>
                <h2>YouTube video</h2>
                <p>Sign in to watch YouTube in sync with the room.</p>
                <a
                  className="button-secondary"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={'https://www.youtube.com/watch?v=' + state.youTubeVideoId}
                >
                  Open on YouTube
                </a>
              </>
            ) : (
              <p>
                {state.sourceUnavailable
                  ? 'This source is available to signed-in room members.'
                  : 'Waiting for the host to choose a video.'}
              </p>
            )}
          </div>
        )}
      </section>
    </>
  );
}
