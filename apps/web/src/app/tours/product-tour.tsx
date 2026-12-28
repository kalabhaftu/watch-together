'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cancel01Icon, ComputerVideoIcon, GridViewIcon, Home01Icon, Message01Icon, Settings01Icon, UserGroupIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useViewer } from '../viewer';
import { consumeTourReplay, hasSeenTour, markTourSeen, rememberTourRoom, type TourKind, type TourSurface } from './tour-storage';
import { tourSteps } from './tour-steps';
import styles from './product-tour.module.css';

const illustrations = [GridViewIcon, ComputerVideoIcon, Message01Icon, Settings01Icon];

export function ProductTour({ kind, roomId }: { kind: TourKind; roomId?: string }) {
  const viewer = useViewer();
  if (!viewer) return null;
  return <TourSession key={viewer.id + ':' + kind} accountId={viewer.id} kind={kind} roomId={roomId} />;
}

export function GuestRoomTour() {
  return <TourSession accountId="guest-device" kind="guest-room" />;
}

export function GuestRoomTourReplay() {
  return <button className="button-secondary" type="button" onClick={() => window.dispatchEvent(new Event('watch:replay-guest-room-tour'))}>Replay room guide</button>;
}

function TourSession({ accountId, kind, roomId }: { accountId: string; kind: TourSurface; roomId?: string }) {
  const card = useRef<HTMLDivElement>(null);
  const [steps, setSteps] = useState<(typeof tourSteps)[TourSurface]>([]);
  const [step, setStep] = useState(0);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const [portal, setPortal] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (kind === 'room' && roomId) rememberTourRoom(accountId, roomId);
    let pending = kind !== 'guest-room' && consumeTourReplay(accountId, kind) || !hasSeenTour(accountId, kind);
    const start = () => {
      const available = tourSteps[kind].filter(({ target }) => document.querySelector(target)?.getClientRects().length);
      if (!available.length) return false;
      setSteps(available);
      setStep(0);
      setPortal((document.fullscreenElement as HTMLElement | null) ?? document.body);
      return true;
    };
    const tick = () => { if (pending && start()) pending = false; };
    const replay = () => { start(); };
    const event = kind === 'guest-room' ? 'watch:replay-guest-room-tour' : 'watch:replay-' + kind + '-tour';
    window.addEventListener(event, replay);
    tick();
    const timer = window.setInterval(tick, 500);
    const stop = window.setTimeout(() => window.clearInterval(timer), 10000);
    return () => { window.clearInterval(timer); window.clearTimeout(stop); window.removeEventListener(event, replay); };
  }, [accountId, kind, roomId]);

  const targetSelector = steps[step]?.target;
  useLayoutEffect(() => {
    if (!targetSelector || !portal) return;
    const target = document.querySelector<HTMLElement>(targetSelector);
    if (!target) return;
    target.classList.add(styles.target);
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const place = () => {
      if (!card.current) return;
      const r = target.getBoundingClientRect();
      const box = card.current.getBoundingClientRect();
      const gap = 14, edge = 12, w = window.innerWidth, h = window.innerHeight;
      const left = Math.max(edge, Math.min(r.left, w - box.width - edge));
      const below = r.bottom + gap, above = r.top - box.height - gap;
      const top = below + box.height <= h - edge ? below : above >= edge ? above : Math.max(edge, h - box.height - edge);
      setPosition(old => old?.left === left && old.top === top ? old : { left, top });
    };
    place();
    const observer = new ResizeObserver(place);
    if (card.current) observer.observe(card.current);
    observer.observe(target);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      target.classList.remove(styles.target);
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [targetSelector, portal]);

  function finish() {
    markTourSeen(accountId, kind);
    setSteps([]);
    setPortal(null);
    setPosition(null);
  }
  useEffect(() => {
    if (!portal) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') finish(); };
    const fullscreen = () => setPortal((document.fullscreenElement as HTMLElement | null) ?? document.body);
    window.addEventListener('keydown', key);
    document.addEventListener('fullscreenchange', fullscreen);
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', fullscreen); };
  }, [portal, accountId, kind]);

  if (!portal || !steps[step]) return null;
  const icon = targetSelector?.includes('section-options') ? Message01Icon
    : targetSelector?.includes('room-more') ? Settings01Icon
    : targetSelector?.includes('home-rooms') ? UserGroupIcon
    : targetSelector?.includes('home-actions') ? Home01Icon
    : targetSelector?.includes('source-tabs') ? ComputerVideoIcon
    : illustrations[0];
  return createPortal(
    <div ref={card} className={styles.card} role="dialog" aria-modal="false" aria-labelledby="tour-title" aria-describedby="tour-description"
      style={position ? { left: position.left, top: position.top } : { right: 12, bottom: 12 }}>
      <div className={styles.top}>
        <span className={styles.eyebrow}>Quick guide · {step + 1} of {steps.length}</span>
        <button className={styles.close} type="button" aria-label="Skip guide" onClick={finish}><HugeiconsIcon icon={Cancel01Icon} size={20} aria-hidden /></button>
      </div>
      <div className={styles.content}>
        <span className={styles.art}><HugeiconsIcon icon={icon} size={30} aria-hidden /></span>
        <div><h2 id="tour-title">{steps[step].title}</h2><p id="tour-description">{steps[step].description}</p></div>
      </div>
      <div className={styles.progress} aria-hidden>{steps.map((s, i) => <span key={s.target} data-active={i <= step} />)}</div>
      <div className={styles.actions}>
        <button className={styles.skip} type="button" onClick={finish}>Skip guide</button>
        <div>{step > 0 && <button className="button-secondary" type="button" onClick={() => { setPosition(null); setStep(step - 1); }}>Back</button>}
          <button className="button-primary" type="button" onClick={() => step + 1 === steps.length ? finish() : (setPosition(null), setStep(step + 1))}>{step + 1 === steps.length ? 'Done' : 'Next'}</button></div>
      </div>
    </div>, portal);
}
