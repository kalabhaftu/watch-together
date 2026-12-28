'use client';
import { ThemeSelect } from '../ui/theme-select';


import { ArrowRight01Icon, Cancel01Icon, PlayListIcon, Tick02Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { readRoomList, type RoomSummary } from '../room-contracts';
import { RoomRequestError, roomRequest } from '../room-request';
import { queueRoomMediaAsset } from './[id]/room-media-client';
import { addLinkToRoomQueue } from './room-queue-client';

export type QueueTarget =
  | { kind: 'upload'; assetId: string; title: string }
  | { kind: 'link'; sourceUrl: string; title: string };

export function RoomQueueDialog({ target, onClose }: { target: QueueTarget; onClose(): void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const selectId = useId();
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null);
  const [roomId, setRoomId] = useState('');
  const [readError, setReadError] = useState('');
  const [writeError, setWriteError] = useState('');
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [addedTo, setAddedTo] = useState<RoomSummary | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    let active = true;
    void roomRequest('/api/rooms', 'GET')
      .then((value) => {
        if (!active) return;
        const list = readRoomList(value);
        if (!list) throw new Error('Could not load your rooms.');
        const owned = list.filter((room) => room.role.toLowerCase() === 'owner');
        setRooms(owned);
        if (owned.length === 1) setRoomId(owned[0].id);
      })
      .catch((error) => {
        if (active) setReadError(error instanceof RoomRequestError ? error.message : 'Could not load your rooms.');
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (addedTo) headingRef.current?.focus();
  }, [addedTo]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const room = rooms?.find((item) => item.id === roomId);
    if (!room || pending.current || addedTo) return;
    setWriteError('');
    pending.current = true;
    setBusy(true);
    try {
      if (target.kind === 'upload') await queueRoomMediaAsset(room.id, target.assetId);
      else await addLinkToRoomQueue(room.id, target.sourceUrl, target.title);
      setAddedTo(room);
    } catch (error) {
      setWriteError(error instanceof RoomRequestError ? error.message : 'Could not add this video. Try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="room-queue-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (pending.current) event.preventDefault();
      }}
      onClose={onClose}
    >
      <header>
        <h2 id={titleId} ref={headingRef} tabIndex={-1}>
          {addedTo ? 'Added to queue' : 'Add to room queue'}
        </h2>
        <button
          className="room-queue-close"
          type="button"
          disabled={busy}
          aria-label="Close dialog"
          onClick={() => dialogRef.current?.close()}
        >
          <HugeiconsIcon icon={Cancel01Icon} size={20} aria-hidden />
        </button>
      </header>
      {addedTo ? (
        <div className="room-queue-feedback">
          <p>
            <HugeiconsIcon icon={Tick02Icon} size={18} aria-hidden /> Added to {addedTo.name}.
          </p>
          <Link className="button-primary" href={`/rooms/${encodeURIComponent(addedTo.id)}`}>
            Open room <HugeiconsIcon icon={ArrowRight01Icon} size={18} aria-hidden />
          </Link>
        </div>
      ) : (
        <>
          <p className="room-queue-target">{target.title}</p>
          {readError ? (
            <div className="room-queue-feedback">
              <p role="alert">{readError}</p>
              <button
                className="button-secondary"
                type="button"
                onClick={() => {
                  setReadError('');
                  retry((value) => value + 1);
                }}
              >
                Try again
              </button>
            </div>
          ) : rooms === null ? (
            <p role="status">Loading rooms…</p>
          ) : !rooms.length ? (
            <div className="room-queue-feedback">
              <p>You don’t own a room yet. Create a room to add this to its queue.</p>
              <Link className="button-primary" href="/rooms?create=1">
                Create room
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} aria-busy={busy}>
              <label htmlFor={selectId}>Room</label>
              <ThemeSelect
                id={selectId}
                value={roomId}
                disabled={busy}
                required
                onChange={(event) => setRoomId(event.currentTarget.value)}
              >
                <option value="" disabled>
                  Choose a room
                </option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name}
                  </option>
                ))}
              </ThemeSelect>
              <p className="room-queue-note">
                {target.kind === 'upload'
                  ? 'Room members can play this upload.'
                  : 'Room members can see and open this link.'}
              </p>
              {writeError && (
                <p className="form-message form-message-error" role="alert">
                  {writeError}
                </p>
              )}
              <button className="button-primary" type="submit" disabled={!roomId || busy}>
                <HugeiconsIcon icon={PlayListIcon} size={18} aria-hidden />
                {busy ? 'Adding…' : 'Add to queue'}
              </button>
            </form>
          )}
        </>
      )}
    </dialog>
  );
}
