import { useEffect, useState } from 'react';
import type { SharedSubtitleTrack } from '../../../packages/contracts/subtitles';
import { loadDesktopPrivateSubtitleContent, loadDesktopPrivateSubtitles } from './desktop-private-playback-client';

export function useDesktopPrivateSubtitles(capability: string | null, libraryRevision = 0) {
  const [tracks, setTracks] = useState<SharedSubtitleTrack[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [trackUrl, setTrackUrl] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [trackLoading, setTrackLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    setTracks([]);
    setSelectedId('');
  }, [capability]);

  useEffect(() => {
    let active = true;
    setError('');
    if (!capability) { setListLoading(false); return; }
    setListLoading(true);
    void loadDesktopPrivateSubtitles(capability).then((items) => {
      if (!active) return;
      if (!items) throw new Error('Invalid subtitle list.');
      setTracks(items);
      setSelectedId((selected) => items.some((track) => track.id === selected) ? selected : '');
    }).catch(() => { if (active) setError('Saved subtitles could not be loaded.'); })
      .finally(() => { if (active) setListLoading(false); });
    return () => { active = false; };
  }, [capability, revision, libraryRevision]);

  useEffect(() => {
    let active = true;
    let url: string | null = null;
    setTrackUrl(null);
    if (!capability || !selectedId) { setTrackLoading(false); return; }
    setTrackLoading(true);
    setError('');
    void loadDesktopPrivateSubtitleContent(capability, selectedId).then((content) => {
      if (!active) return;
      if (!content) throw new Error('Invalid subtitle content.');
      url = URL.createObjectURL(new Blob([content], { type: 'text/vtt' }));
      setTrackUrl(url);
    }).catch(() => {
      if (active) { setSelectedId(''); setError('The saved subtitle could not be loaded.'); }
    }).finally(() => { if (active) setTrackLoading(false); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [capability, selectedId]);

  return {
    tracks, selectedId, trackUrl, loading: listLoading || trackLoading, error,
    select: (id: string) => { if (!id || tracks.some((track) => track.id === id)) setSelectedId(id); },
    retry: () => setRevision((value) => value + 1),
    failed: () => { setSelectedId(''); setError('The saved subtitle could not be displayed.'); },
  };
}
