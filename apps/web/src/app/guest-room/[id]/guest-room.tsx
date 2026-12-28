'use client';

import { Message01Icon, PlayIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import Link from 'next/link';
import { useState } from 'react';
import { GuestRoomTour, GuestRoomTourReplay } from '../../tours/product-tour';
import { GuestAccountPrompt } from './guest-account-prompt';
import { GuestRoomYouTube } from './guest-room-youtube';
import { GuestRoomVideo } from './guest-room-video';
import { useGuestRoomState } from './use-guest-room-state';
import styles from './guest-room.module.css';

export function GuestRoom({ roomId }: { roomId: string }) {
  const [sourceApproved, approveSource] = useState<string | null>(null);
  const [promptOpen, setPromptOpen] = useState(false);
  const { state, failure, reconnecting, retry, offset, controlBusy, controlError, sendCommand } = useGuestRoomState(roomId);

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
                approveSource(null);
                retry();
              }}
            >
              Try again
            </button>
          </div>
        ) : playback && state?.youTubeVideoId ? (
          <GuestRoomYouTube key={state.youTubeVideoId} roomId={roomId} videoId={state.youTubeVideoId} snapshot={playback} offset={offset}
            canControl={state.canControlPlayback} busy={controlBusy || reconnecting} onCommand={sendCommand} />
        ) : url && playback && sourceApproved === url ? (
          <GuestRoomVideo key={url} snapshot={playback} url={url} offset={offset}
            canControl={state?.canControlPlayback ?? false} busy={controlBusy || reconnecting} onCommand={sendCommand} />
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
      {reconnecting && <p role="status">Connection interrupted. Reconnecting to the room...</p>}
      {controlError && <p role="alert">{controlError}</p>}
      <section className={styles.accountBar} aria-label="Account features" data-tour-guest-account>
        <div>
          <h2>Chat, calls and screen sharing</h2>
          <p>Continue with a guest account or sign in to use them. Viewing through your invitation link stays open if you cancel.</p>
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
