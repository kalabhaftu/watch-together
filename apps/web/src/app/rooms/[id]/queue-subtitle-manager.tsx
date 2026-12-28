'use client';

import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { MAX_SHARED_SUBTITLE_BYTES, MAX_SHARED_SUBTITLES_PER_ASSET } from '../../../../../../packages/contracts/media-library';
import {
  convertSubtitleToWebVtt,
  MAX_SUBTITLE_FILE_BYTES,
  type SharedSubtitleTrack,
} from '../../../../../../packages/contracts/subtitles';
import { addQueueSubtitle, deleteQueueSubtitle, loadQueueSubtitles } from './queue-subtitle-client';

type QueueSubtitleManagerProps = {
  roomId: string;
  itemId: string;
  onChanged(): void | Promise<void>;
};

function messageFor(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'Could not update subtitles. Refresh before retrying.';
}

export function QueueSubtitleManager(props: QueueSubtitleManagerProps) {
  return <QueueSubtitleManagerForItem key={`${props.roomId}/${props.itemId}`} {...props} />;
}

function QueueSubtitleManagerForItem({ roomId, itemId, onChanged }: QueueSubtitleManagerProps) {
  const regionId = useId();
  const controller = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tracks, setTracks] = useState<SharedSubtitleTrack[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [language, setLanguage] = useState('en');
  const [label, setLabel] = useState('');
  const [labelEdited, setLabelEdited] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const active = new AbortController();
    controller.current = active;
    return () => { active.abort(); controller.current = null; };
  }, []);

  function begin(): AbortSignal | null {
    if (inFlight.current || !controller.current || controller.current.signal.aborted) return null;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    return controller.current.signal;
  }

  function finish(signal: AbortSignal) {
    inFlight.current = false;
    if (!signal.aborted) setBusy(false);
  }

  async function refresh() {
    const signal = begin();
    if (!signal) return;
    try {
      const items = await loadQueueSubtitles(roomId, itemId, signal);
      if (!signal.aborted) { setTracks(items); setLoaded(true); }
    } catch (cause) {
      if (!signal.aborted) setError(messageFor(cause));
    } finally { finish(signal); }
  }

  async function notifyChanged(signal: AbortSignal) {
    try { await onChanged(); }
    catch {
      if (!signal.aborted) setError('Subtitles were updated, but the room could not refresh. Refresh the room to see changes.');
    }
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = '';
    if (!selected) return;
    setError('');
    setNotice('');
    if (selected.size > MAX_SUBTITLE_FILE_BYTES || !/\.(srt|vtt)$/i.test(selected.name)) {
      setFile(null);
      setError('Choose an SRT or VTT file up to 5 MiB. The converted track must fit within 512 KiB.');
      return;
    }
    setFile(selected);
    if (!labelEdited) setLabel(selected.name.replace(/\.[^.]+$/u, '').replace(/[\u0000-\u001F\u007F]/gu, '').trim().slice(0, 64));
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !loaded || tracks.length >= MAX_SHARED_SUBTITLES_PER_ASSET) return;
    const signal = begin();
    if (!signal) return;
    try {
      const content = convertSubtitleToWebVtt(file.name, await file.text());
      if (new TextEncoder().encode(content).byteLength > MAX_SHARED_SUBTITLE_BYTES) {
        throw new Error('The converted track exceeds 512 KiB. Choose a smaller file.');
      }
      const track = await addQueueSubtitle(roomId, itemId, { language: language.trim(), label: label.trim(), content }, signal);
      if (signal.aborted) return;
      setTracks((current) => [...current.filter((entry) => entry.id !== track.id), track]);
      setFile(null);
      setLabel('');
      setLabelEdited(false);
      setNotice('Subtitle saved.');
      await notifyChanged(signal);
    } catch (cause) {
      if (!signal.aborted) setError(messageFor(cause));
    } finally { finish(signal); }
  }

  async function remove(track: SharedSubtitleTrack) {
    const signal = begin();
    if (!signal) return;
    try {
      await deleteQueueSubtitle(roomId, itemId, track.id, signal);
      if (signal.aborted) return;
      setTracks((current) => current.filter((entry) => entry.id !== track.id));
      setConfirmId(null);
      setNotice('Subtitle removed.');
      await notifyChanged(signal);
    } catch (cause) {
      if (!signal.aborted) setError(messageFor(cause));
    } finally { finish(signal); }
  }

  return (
    <div>
      <button
        className="button-secondary"
        type="button"
        aria-expanded={expanded}
        aria-controls={regionId}
        onClick={() => {
          setExpanded(!expanded);
          if (!expanded && !loaded) void refresh();
        }}
      >
        {expanded ? 'Hide subtitles' : 'Manage subtitles'}
      </button>
      {expanded ? (
        <div id={regionId}>
          <Link className="button-secondary" href={`/rooms/${encodeURIComponent(roomId)}/queue/${encodeURIComponent(itemId)}/subtitle-search`} prefetch={false}>
            Search for subtitles
          </Link>
          <p className="fine-print">Save up to 8 tracks, one per language. SRT and VTT files must convert to plain-text WebVTT under 512 KiB.</p>
          {busy ? <p role="status">Updating subtitles…</p> : null}
          {loaded && !tracks.length ? <p>No subtitles saved for this item.</p> : null}
          {tracks.length ? (
            <ul>
              {tracks.map((track) => (
                <li key={track.id}>
                  <span>{track.label} · {track.language} · {Math.ceil(track.sizeBytes / 1024)} KiB</span>{' '}
                  {confirmId === track.id ? (
                    <>
                      <button type="button" className="button-secondary" disabled={busy} onClick={() => void remove(track)}>Remove subtitle</button>{' '}
                      <button type="button" className="button-secondary" disabled={busy} onClick={() => setConfirmId(null)}>Cancel</button>
                    </>
                  ) : (
                    <button type="button" className="button-secondary" disabled={busy} onClick={() => setConfirmId(track.id)} aria-label={`Remove ${track.label}`}>Remove</button>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
          <form onSubmit={(event) => void upload(event)}>
            <label>
              Subtitle file
              <input type="file" accept=".srt,.vtt,text/vtt,application/x-subrip" disabled={busy} onChange={chooseFile} />
            </label>
            {file ? <p className="fine-print">Selected file: {file.name}</p> : null}
            <label>
              Language code
              <input value={language} maxLength={35} required disabled={busy} onChange={(event) => setLanguage(event.currentTarget.value)} placeholder="en" />
            </label>
            <label>
              Track label
              <input value={label} maxLength={64} required disabled={busy} onChange={(event) => { setLabelEdited(true); setLabel(event.currentTarget.value); }} placeholder="English" />
            </label>
            <button className="button-secondary" type="submit" disabled={busy || !loaded || !file || tracks.length >= MAX_SHARED_SUBTITLES_PER_ASSET}>Save subtitle</button>
          </form>
          {tracks.length >= MAX_SHARED_SUBTITLES_PER_ASSET ? <p className="fine-print">Remove a track before adding another.</p> : null}
          <button className="button-secondary" type="button" disabled={busy} onClick={() => void refresh()}>Refresh subtitles</button>
          {error ? <p role="alert">{error}</p> : null}
          {notice ? <p role="status">{notice}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
