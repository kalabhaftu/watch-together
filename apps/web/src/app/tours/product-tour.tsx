'use client';

import { useEffect, useRef, useState } from 'react';
import { Cancel01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useViewer } from '../viewer';
import { consumeTourReplay, hasSeenTour, markTourSeen, rememberTourRoom, type TourKind, type TourSurface } from './tour-storage';
import { tourSteps } from './tour-steps';
import styles from './product-tour.module.css';

export function ProductTour({ kind, roomId }: { kind: TourKind; roomId?: string }) {
  const viewer = useViewer();
  if (!viewer) return null;
  return <TourSession key={`${viewer.id}:${kind}`} accountId={viewer.id} kind={kind} roomId={roomId} />;
}

export function GuestRoomTour() {
  return <TourSession accountId="guest-device" kind="guest-room" />;
}

export function GuestRoomTourReplay() {
  return <button className="button-secondary" type="button" onClick={() => window.dispatchEvent(new Event('watch:replay-guest-room-tour'))}>Room guide</button>;
}

function TourSession({ accountId, kind, roomId }: { accountId: string; kind: TourSurface; roomId?: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [steps, setSteps] = useState<(typeof tourSteps)[TourSurface]>([]);
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (kind === 'room' && roomId) rememberTourRoom(accountId, roomId);
    const replay = kind !== 'guest-room' && consumeTourReplay(accountId, kind);
    if (!replay && hasSeenTour(accountId, kind)) return;
    const available = tourSteps[kind].filter(({ target }) => {
      const element = document.querySelector<HTMLElement>(target);
      return element && element.getClientRects().length > 0;
    });
    if (available.length) {
      setSteps(available);
      setOpen(true);
    }
  }, [accountId, kind, roomId]);

  useEffect(() => {
    if (kind !== 'guest-room') return;
    function replay() {
      const available = tourSteps['guest-room'].filter(({ target }) => document.querySelector(target)?.getClientRects().length);
      if (!available.length) return;
      setSteps(available);
      setStep(0);
      setOpen(true);
    }
    window.addEventListener('watch:replay-guest-room-tour', replay);
    return () => window.removeEventListener('watch:replay-guest-room-tour', replay);
  }, [kind]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, [open]);

  useEffect(() => {
    if (!open || !steps[step]) return;
    const target = document.querySelector<HTMLElement>(steps[step].target);
    if (!target) return;
    target.classList.add(styles.target);
    const rect = target.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) target.scrollIntoView({ block: 'center', behavior: 'auto' });
    return () => target.classList.remove(styles.target);
  }, [open, step, steps]);

  function finish() {
    markTourSeen(accountId, kind);
    setOpen(false);
  }

  if (!open || !steps[step]) return null;
  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="product-tour-title"
      aria-describedby="product-tour-description"
      onCancel={(event) => { event.preventDefault(); finish(); }}
    >
      <div className={styles.top}>
        <span>Step {step + 1} of {steps.length}</span>
        <button className={styles.close} type="button" aria-label="Skip tour" onClick={finish}>
          <HugeiconsIcon icon={Cancel01Icon} size={19} aria-hidden />
        </button>
      </div>
      <h2 id="product-tour-title">{steps[step].title}</h2>
      <p id="product-tour-description">{steps[step].description}</p>
      <div className={styles.actions}>
        <button className="button-secondary" type="button" onClick={finish}>Skip tour</button>
        <div>
          {step > 0 && <button className="button-secondary" type="button" onClick={() => setStep(step - 1)}>Back</button>}
          <button className="button-primary" type="button" onClick={() => step + 1 === steps.length ? finish() : setStep(step + 1)}>
            {step + 1 === steps.length ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
