import { useEffect, useState } from 'react';
import type { SharedSubtitleTrack } from '../../../packages/contracts/subtitles';

type Selection = { key: string; id: string };
type TrackList = { key: string; items: SharedSubtitleTrack[] };
type TrackUrl = { key: string; id: string; url: string };

export function useDesktopSavedSubtitleSelection(
  key: string | null,
  loadList: () => Promise<SharedSubtitleTrack[] | null>,
  loadContent: (id: string) => Promise<string | null>,
  externalRevision = 0,
) {
  const [list, setList] = useState<TrackList | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [trackUrl, setTrackUrl] = useState<TrackUrl | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const tracks = list?.key === key ? list.items : [];
  const selectedId = selection?.key === key && tracks.some((track) => track.id === selection.id) ? selection.id : '';

  useEffect(() => {
    let active = true;
    if (!key) return;
    setLoadingKey(key);
    setError(null);
    void loadList().then((items) => {
      if (!active) return;
      if (!items) throw new Error('Invalid subtitle list.');
      setList({ key, items });
    }).catch(() => {
      if (active) setError({ key, message: 'Saved subtitles could not be loaded.' });
    }).finally(() => { if (active) setLoadingKey(null); });
    return () => { active = false; };
  }, [key, loadList, revision, externalRevision]);

  useEffect(() => {
    let active = true;
    let url: string | null = null;
    setTrackUrl(null);
    if (!key || !selectedId) return;
    setError(null);
    void loadContent(selectedId).then((content) => {
      if (!active) return;
      if (!content) throw new Error('Invalid subtitle content.');
      url = URL.createObjectURL(new Blob([content], { type: 'text/vtt' }));
      setTrackUrl({ key, id: selectedId, url });
    }).catch(() => {
      if (active) {
        setSelection(null);
        setError({ key, message: 'The saved subtitle could not be loaded.' });
      }
    });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [key, selectedId, loadContent]);

  return {
    tracks, selectedId,
    trackUrl: trackUrl?.key === key && trackUrl.id === selectedId ? trackUrl.url : null,
    loading: Boolean(key && loadingKey === key),
    error: error?.key === key ? error.message : '',
    select: (id: string) => { if (key && (!id || tracks.some((track) => track.id === id))) setSelection(id ? { key, id } : null); },
    retry: () => setRevision((value) => value + 1),
    failed: () => {
      setSelection(null);
      if (key) setError({ key, message: 'The saved subtitle could not be displayed.' });
    },
  };
}
