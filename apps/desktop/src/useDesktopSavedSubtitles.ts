import { useCallback, useEffect, useRef, useState } from 'react';
import {
  convertSubtitleToWebVtt, MAX_SUBTITLE_FILE_BYTES, readSharedSubtitleInput,
  type SharedSubtitleTrack,
} from '../../../packages/contracts/subtitles';
import { addDesktopLibrarySubtitle, deleteDesktopLibrarySubtitle, listDesktopLibrarySubtitles } from './desktop-library-subtitles-client';
import { addDesktopQueueSubtitle, deleteDesktopQueueSubtitle, listDesktopQueueSubtitles } from './desktop-queue-subtitles-client';

function message(error: unknown) {
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'Saved subtitles could not be updated. Try again.';
}

export function useDesktopSavedSubtitles(targetId: string, accountId: string, onChanged: () => void, roomId?: string) {
  const [tracks, setTracks] = useState<SharedSubtitleTrack[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const generation = useRef(0);
  const busyRef = useRef(false);

  const refresh = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);
    try {
      const items = await (roomId ? listDesktopQueueSubtitles(roomId, targetId, accountId) : listDesktopLibrarySubtitles(targetId, accountId));
      if (current !== generation.current) return;
      setTracks(items);
      setLoaded(true);
    } catch (cause) {
      if (current === generation.current) setError(message(cause));
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [targetId, accountId, roomId]);

  useEffect(() => {
    void refresh();
    return () => { generation.current += 1; };
  }, [refresh]);

  async function save(file: File, language: string, label: string): Promise<boolean> {
    if (busyRef.current || !loaded || tracks.length >= 8) return false;
    busyRef.current = true;
    setBusy('save');
    setError('');
    setNotice('');
    let submitted = false;
    try {
      if (file.size > MAX_SUBTITLE_FILE_BYTES) throw new Error('Choose an SRT or VTT file up to 5 MiB.');
      const content = convertSubtitleToWebVtt(file.name, await file.text());
      const input = readSharedSubtitleInput({ language, label, content });
      if (!input) throw new Error('Use a valid language, label and plain-text WebVTT track up to 512 KiB.');
      submitted = true;
      await (roomId ? addDesktopQueueSubtitle(roomId, targetId, accountId, input) : addDesktopLibrarySubtitle(targetId, accountId, input));
      setNotice('Subtitle saved.');
      onChanged();
      await refresh();
      return true;
    } catch (cause) {
      setError(submitted ? 'Save could not be confirmed. Check the refreshed track list before retrying. ' + message(cause) : message(cause));
      if (submitted) await refresh();
      return false;
    } finally { busyRef.current = false; setBusy(null); }
  }

  async function remove(track: SharedSubtitleTrack) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(track.id);
    setError('');
    setNotice('');
    try {
      await (roomId ? deleteDesktopQueueSubtitle(roomId, targetId, accountId, track.id) : deleteDesktopLibrarySubtitle(targetId, accountId, track.id));
      setNotice('Subtitle removed.');
      onChanged();
      await refresh();
    } catch (cause) {
      setError('Removal could not be confirmed. Check the refreshed track list before retrying. ' + message(cause));
      await refresh();
    } finally { busyRef.current = false; setBusy(null); }
  }

  return { tracks, loaded, loading, busy, error, notice, refresh, save, remove };
}
