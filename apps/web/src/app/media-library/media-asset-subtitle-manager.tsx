'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { MAX_SHARED_SUBTITLE_BYTES, type MediaAsset, type SharedSubtitleTrack } from './media-library-contract';
import { addMediaAssetSubtitle, deleteMediaAssetSubtitle, loadMediaAssetSubtitles } from './media-library-client';
import { MediaLibraryError } from './media-library-client';
import { convertSubtitleToWebVtt, MAX_SUBTITLE_FILE_BYTES } from '../../../../../packages/contracts/subtitles';
import { formatMediaBytes } from './media-library-format';
import styles from './media-library.module.css';

type Props = { asset: MediaAsset; onLibraryChanged(): Promise<void> | void };

function baseName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/u, '')
    .trim()
    .slice(0, 64);
}

function errorMessage(cause: unknown): string {
  if (cause instanceof MediaLibraryError) {
    if (cause.status === 409)
      return 'Could not save subtitles. Check the 512 KiB limit and the 8-track limit per video.';
    if (cause.status === 413) return 'Choose a WebVTT file up to 512 KiB.';
    return cause.message;
  }
  return cause instanceof Error ? cause.message : 'Could not update subtitles. Try again.';
}

export function MediaAssetSubtitleManager({ asset, onLibraryChanged }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [items, setItems] = useState<SharedSubtitleTrack[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [language, setLanguage] = useState('en');
  const [label, setLabel] = useState('');
  const [labelEdited, setLabelEdited] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh() {
    setLoading(true);
    setError('');
    try {
      setItems(await loadMediaAssetSubtitles(asset.id));
      setLoaded(true);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  async function toggle() {
    const next = !expanded;
    setExpanded(next);
    setError('');
    setNotice('');
    if (next && !loaded) await refresh();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = '';
    setError('');
    setNotice('');
    if (!selected) return;
    if (selected.size > MAX_SUBTITLE_FILE_BYTES) {
      setFile(null);
      setError('Choose an SRT or VTT file up to 5 MiB. The converted track must fit within 512 KiB.');
      return;
    }
    setFile(selected);
    if (!labelEdited) setLabel(baseName(selected.name));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busyId) return;
    setBusyId('upload');
    setError('');
    setNotice('');
    try {
      const content = convertSubtitleToWebVtt(file.name, await file.text());
      if (new TextEncoder().encode(content).byteLength > MAX_SHARED_SUBTITLE_BYTES) {
        throw new Error('The converted track exceeds 512 KiB. Choose a smaller file.');
      }
      await addMediaAssetSubtitle(asset.id, { language, label: label.trim(), content });
      setFile(null);
      setLabel('');
      setLabelEdited(false);
      setNotice('Subtitles saved.');
      await onLibraryChanged();
      await refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(track: SharedSubtitleTrack) {
    setBusyId(track.id);
    setError('');
    setNotice('');
    try {
      await deleteMediaAssetSubtitle(asset.id, track.id);
      setNotice(`${track.label} was removed.`);
      await onLibraryChanged();
      await refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className={styles.subtitleManager}>
      <button className={styles.textButton} type="button" aria-expanded={expanded} onClick={() => void toggle()}>
        {expanded
          ? 'Hide saved subtitles'
          : `Manage subtitles${asset.subtitleBytes ? ` · ${formatMediaBytes(asset.subtitleBytes)}` : ''}`}
      </button>

      {expanded ? (
        <div className={styles.subtitleManagerContent}>
          <Link className={styles.textButton} href={`/media-library/${encodeURIComponent(asset.id)}/subtitle-search`} prefetch={false}>
            Search for subtitles
          </Link>
          <p className={styles.subtitleHint}>
            Sharing a video with a room also shares its subtitles. Save up to 8 tracks, one per language, up to 512 KiB
            each after conversion.
          </p>
          {loading ? (
            <p className={styles.status} role="status">
              Loading saved subtitles…
            </p>
          ) : null}
          {!loading && items.length === 0 && loaded ? <p className={styles.status}>No subtitles yet.</p> : null}

          {items.length > 0 ? (
            <ul className={styles.subtitleList}>
              {items.map((track) => (
                <li key={track.id} className={styles.subtitleRow}>
                  <span>
                    <strong>{track.label}</strong>
                    <small>
                      {track.language} · {formatMediaBytes(track.sizeBytes)}
                    </small>
                  </span>
                  <button
                    className={styles.textButton}
                    type="button"
                    disabled={busyId !== null || loading}
                    onClick={() => void remove(track)}
                  >
                    {busyId === track.id ? 'Removing…' : 'Remove'}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <form className={styles.subtitleForm} onSubmit={(event) => void handleSubmit(event)}>
            <label className={styles.subtitleFile}>
              {file ? file.name : 'Choose .srt or .vtt file'}
              <input
                type="file"
                accept=".srt,.vtt,text/vtt,application/x-subrip"
                onChange={handleFileChange}
                disabled={busyId !== null || loading}
              />
            </label>
            <label className={styles.subtitleField}>
              Language
              <input
                value={language}
                onChange={(event) => setLanguage(event.currentTarget.value)}
                maxLength={35}
                required
                disabled={busyId !== null || loading}
                placeholder="en"
              />
            </label>
            <label className={styles.subtitleField}>
              Track label
              <input
                value={label}
                onChange={(event) => {
                  setLabelEdited(true);
                  setLabel(event.currentTarget.value);
                }}
                maxLength={64}
                required
                disabled={busyId !== null || loading}
                placeholder="English"
              />
            </label>
            <button
              className={styles.secondaryButton}
              type="submit"
              disabled={!file || busyId !== null || loading || items.length >= 8}
            >
              {busyId === 'upload' ? 'Saving…' : 'Save subtitle'}
            </button>
          </form>
          {items.length >= 8 ? (
            <p className={styles.subtitleHint}>Remove a track before adding another. The limit is 8.</p>
          ) : null}
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p className={styles.notice} role="status">
              {notice}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
