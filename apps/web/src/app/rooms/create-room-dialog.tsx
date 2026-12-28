'use client';

import { Cancel01Icon, PlusSignIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { readRoomFromResponse } from '../room-contracts';
import { RoomRequestError, roomRequest } from '../room-request';
import { normalizeRoomName } from '../room-name';

export function CreateRoomDialog({ initialOpen }: { initialOpen: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const roomNameInputRef = useRef<HTMLInputElement>(null);
  const [roomName, setRoomName] = useState('');
  const [nameError, setNameError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialOpen && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      roomNameInputRef.current?.focus();
    }
  }, [initialOpen]);

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = normalizeRoomName(roomName);
    if (!name) {
      setMessage('');
      setNameError('Room name must be between 1 and 80 characters.');
      roomNameInputRef.current?.focus();
      return;
    }
    setNameError('');
    setLoading(true);
    setMessage('');
    try {
      const result = await roomRequest('/api/rooms', 'POST', { name });
      const room = readRoomFromResponse(result);
      if (!room) throw new RoomRequestError('The room service returned an unexpected response.', 502);
      router.push(`/rooms/${encodeURIComponent(room.id)}`);
    } catch (error) {
      setMessage(error instanceof RoomRequestError ? error.message : 'Could not create the room. Try again.');
      setLoading(false);
    }
  }

  return (
    <>
      <button
        ref={trigger}
        className="button-primary"
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          roomNameInputRef.current?.focus();
        }}
      >
        <HugeiconsIcon icon={PlusSignIcon} size={18} aria-hidden /> Create room
      </button>
      <dialog
        ref={dialog}
        className="create-room-dialog"
        aria-labelledby="create-room-title"
        onCancel={(event) => {
          if (loading) event.preventDefault();
        }}
        onClose={() => {
          trigger.current?.focus();
          if (initialOpen) router.replace('/rooms', { scroll: false });
        }}
      >
        <header>
          <h2 id="create-room-title">Create a room</h2>
          <button type="button" disabled={loading} aria-label="Close dialog" onClick={() => dialog.current?.close()}>
            <HugeiconsIcon icon={Cancel01Icon} size={22} aria-hidden />
          </button>
        </header>
        <form className="room-create-form" onSubmit={createRoom}>
          <label htmlFor="roomName">Room name</label>
          <input
            id="roomName"
            placeholder="Friday movie night"
            name="name"
            ref={roomNameInputRef}
            value={roomName}
            onChange={(event) => {
              const nextName = Array.from(event.currentTarget.value).slice(0, 80).join('');
              setRoomName(nextName);
              if (nameError && normalizeRoomName(nextName)) setNameError('');
            }}
            maxLength={160}
            autoComplete="off"
            required
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? 'roomName-error' : undefined}
          />
          {nameError ? (
            <p className="form-message form-message-error" id="roomName-error" role="alert">
              {nameError}
            </p>
          ) : null}
          {message ? (
            <p className="form-message form-message-error" role="alert">
              {message}
            </p>
          ) : null}
          <button className="button-primary" type="submit" disabled={loading}>
            <HugeiconsIcon icon={PlusSignIcon} size={18} aria-hidden />
            {loading ? 'Creating…' : 'Create room'}
          </button>
        </form>
      </dialog>
    </>
  );
}
