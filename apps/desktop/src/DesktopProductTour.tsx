import { useEffect, useRef, useState } from 'react';
import { consumeDesktopTour, desktopTourSeen, markDesktopTourSeen, rememberDesktopTourRoom, type DesktopTourKind } from './desktop-product-tour-storage';
import styles from './DesktopProductTour.module.css';

const steps = {
  home: [
    { target: '.desktop-home-actions', title: 'Create or join a room', description: 'Start here to create a room or join one with an invite.' },
    { target: '.desktop-home-rooms', title: 'Your rooms', description: 'Open a room from this list or refresh it to see the latest rooms.' },
    { target: '.desktop-home-shortcuts', title: 'Quick access', description: 'Find Discover, your media library, and friends here.' },
  ],
  room: [
    { target: '.desktop-room-header', title: 'Room details', description: 'See the room name and your role. Use the back button to return to rooms.' },
    { target: '.desktop-room-layout', title: 'Watch together', description: 'The room stage contains playback and sharing controls.' },
    { target: '.desktop-room-panel-nav', title: 'Room panels', description: 'Switch between chat, people, room details, and settings.' },
  ],
} satisfies Record<DesktopTourKind, { target: string; title: string; description: string }[]>;

export function DesktopProductTour({ accountId, kind, roomId }: { accountId: string; kind: DesktopTourKind; roomId?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [available, setAvailable] = useState<typeof steps.home>([]);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (kind === 'room' && roomId) rememberDesktopTourRoom(accountId, roomId);
    const replay = consumeDesktopTour(accountId, kind);
    if (!replay && desktopTourSeen(accountId, kind)) return;
    const visible = steps[kind].filter(({ target }) => document.querySelector(target)?.getClientRects().length);
    if (visible.length) { setAvailable(visible); setOpen(true); }
  }, [accountId, kind, roomId]);

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    if (!element.open) element.showModal();
    return () => { if (element.open) element.close(); };
  }, [open]);

  useEffect(() => {
    if (!open || !available[index]) return;
    const target = document.querySelector<HTMLElement>(available[index].target);
    if (!target) return;
    target.classList.add('desktop-tour-target');
    const rect = target.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) target.scrollIntoView({ block: 'center' });
    return () => target.classList.remove('desktop-tour-target');
  }, [open, index, available]);

  function finish() { markDesktopTourSeen(accountId, kind); setOpen(false); }
  if (!open || !available[index]) return null;
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="desktop-tour-title" aria-describedby="desktop-tour-description"
    onCancel={(event) => { event.preventDefault(); finish(); }}>
    <div className={styles.progress}>Step {index + 1} of {available.length}</div>
    <h2 id="desktop-tour-title">{available[index].title}</h2>
    <p id="desktop-tour-description">{available[index].description}</p>
    <div className={styles.actions}>
      <button className="secondary-button" type="button" onClick={finish}>Skip tour</button>
      <div>
        {index > 0 && <button className="secondary-button" type="button" onClick={() => setIndex(index - 1)}>Back</button>}
        <button className="primary-button" type="button" onClick={() => index + 1 === available.length ? finish() : setIndex(index + 1)}>
          {index + 1 === available.length ? 'Done' : 'Next'}
        </button>
      </div>
    </div>
  </dialog>;
}

export function DesktopTourSettings({ onReplay }: { onReplay(kind: DesktopTourKind): void }) {
  return <section className={styles.settings} aria-labelledby="desktop-tour-settings-title">
    <h2 id="desktop-tour-settings-title">Guides</h2>
    <div>
      <button className="secondary-button" type="button" onClick={() => onReplay('home')}>Home tour</button>
      <button className="secondary-button" type="button" onClick={() => onReplay('room')}>Room tour</button>
    </div>
    <p>Room tour opens your last room, or starts when you open a room.</p>
  </section>;
}
