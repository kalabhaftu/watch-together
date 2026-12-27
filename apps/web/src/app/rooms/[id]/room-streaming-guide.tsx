'use client';

import { useEffect, useRef, useState } from 'react';
import { BrowserIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import styles from './room-media-catalog.module.css';
import { LocalVideoStage } from '../../media-playback/local-video-stage';

export type RoomStreamingService = readonly [string, string];

export function RoomStreamingGuide({ service, visible, onBack, onShare }: {
  service: RoomStreamingService; visible: boolean; onBack(): void; onShare(): void;
}) {
  const [launched, setLaunched] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!visible) video.current?.pause();
    else if (launched) void video.current?.play().catch(() => undefined);
  }, [visible, launched]);
  return <section className={styles.guide + ' ' + styles.guideStage} aria-label={'Share from ' + service[0]}>
    <button className={styles.back} type="button" onClick={onBack}>← Back to player</button>
    <div className={styles.guideHeading}>
      <span className={styles.art}><HugeiconsIcon icon={BrowserIcon} size={30} aria-hidden /></span>
      <div><h3>Share from {service[0]}</h3><p>Watch together using your browser’s screen sharing.</p></div>
    </div>
    <div className={styles.guideSteps} aria-label="Sharing steps">
      <span data-current={!launched}>{launched ? '✓' : '1'} · Open site</span>
      <span data-current={launched}>2 · Share tab</span>
    </div>
    {!launched ? <>
      <p>Open the official site, sign in if needed, and choose what to watch.</p>
      <button className="button-primary" type="button" onClick={() => {
        const popup = window.open(service[1], '_blank', 'popup,width=1100,height=800');
        if (popup) { popup.opener = null; setLaunched(true); setBlocked(false); }
        else setBlocked(true);
      }}>Open {service[0]}</button>
      {blocked && <p role="status">Your browser blocked the popup. <a href={service[1]} target="_blank" rel="noopener noreferrer" onClick={() => setLaunched(true)}>Open the official site</a>.</p>}
    </> : <>
      <figure className={styles.guideVideo}>
        <LocalVideoStage videoRef={video}>
          <video ref={video} autoPlay muted playsInline loop preload="metadata" aria-label="Example of selecting a browser tab and sharing tab audio">
            <source src="/guides/share-tab-audio.mp4" type="video/mp4" />
          </video>
        </LocalVideoStage>
        <figcaption>Example in Chrome. Your browser’s sharing window may look different.</figcaption>
      </figure>
      <p>Return to this room and choose Share screen. Select the {service[0]} tab or window, then enable tab audio if offered.</p>
      <button className="button-primary" type="button" onClick={onShare}>Go to call controls</button>
      <p>Some services restrict capture or audio. Follow the service’s permissions.</p>
    </>}
  </section>;
}
