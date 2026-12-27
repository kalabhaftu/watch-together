'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { RoomCoverSettings as CoverSettings } from '../../../../../../../packages/contracts/room-cover';
import { getRoomCover, removeRoomCover, saveRoomCover } from '../room-cover-client';
import { normalizeRoomCover } from '../room-cover-normalize';
import styles from './room-cover-settings.module.css';

export function RoomCoverSettings({ roomId }: { roomId: string }) {
  const [settings, setSettings] = useState<CoverSettings | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const running = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setSettings(null); setFailed(false); setMessage(''); setImageFailed(false);
    void getRoomCover(roomId).then((value) => { if (active) setSettings(value); }).catch((error: unknown) => {
      if (active) { setFailed(true); setMessage(error instanceof Error ? error.message : 'Could not load the room cover.'); }
    });
    return () => { active = false; };
  }, [roomId, attempt]);

  async function change(remove: boolean) {
    if (running.current || (!remove && !file)) return;
    running.current = true; setBusy(true); setFailed(false); setMessage('');
    try {
      const result = remove ? await removeRoomCover(roomId) : await saveRoomCover(roomId, await normalizeRoomCover(file!));
      setSettings(result); setImageFailed(false); setFile(null); setConfirmRemove(false);
      if (fileInput.current) fileInput.current.value = '';
      setMessage(remove ? 'Room cover removed.' : 'Room cover saved.');
    } catch (error) {
      setFailed(true); setMessage(error instanceof Error ? error.message : 'The room cover could not be changed.');
      setConfirmRemove(false);
    } finally { running.current = false; setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void change(false); }

  if (!settings) return <div><p role={failed ? 'alert' : 'status'}>{message || 'Loading room cover…'}</p>
    {failed ? <button type="button" className="button-secondary" onClick={() => setAttempt((n) => n + 1)}>Try again</button> : null}</div>;

  return <section className={styles.settings}>
    {settings.hasCover && !imageFailed ? <img key={settings.revision} className={styles.cover}
      src={`/api/rooms/${roomId}/cover?v=${settings.revision}`} alt="Room cover" onError={() => setImageFailed(true)} />
      : <p>{imageFailed ? 'The cover could not be loaded.' : 'This room has no cover image.'}</p>}
    {settings.canManage ? <>
      <form className={styles.form} onSubmit={submit}>
        <label htmlFor="room-cover-file">Choose a cover image</label>
        <input ref={fileInput} id="room-cover-file" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
          onChange={(event) => { setFile(event.target.files?.[0] ?? null); setMessage(''); setFailed(false); }} />
        <button type="submit" className="button-secondary" disabled={busy || !file}>Save cover</button>
      </form>
      {settings.hasCover ? confirmRemove ? <div className={styles.actions}>
        <span>Remove this cover?</span>
        <button type="button" className="button-secondary" disabled={busy} onClick={() => void change(true)}>Confirm removal</button>
        <button type="button" className="button-secondary" disabled={busy} onClick={() => setConfirmRemove(false)}>Cancel</button>
      </div> : <button type="button" className="button-secondary" disabled={busy} onClick={() => setConfirmRemove(true)}>Remove cover</button> : null}
    </> : null}
    {message ? <p role={failed ? 'alert' : 'status'}>{message}</p> : null}
  </section>;
}
