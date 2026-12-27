'use client';

import { useEffect, useState } from 'react';
import { mediaLibrarySubtitleTrackPath, type SharedSubtitleTrack } from '../../../../../packages/contracts/subtitles';
import { loadMediaAssetSubtitles } from './media-library-client';

type SubtitleState = { assetId: string; tracks: SharedSubtitleTrack[]; selectedId: string; error: string; loading: boolean };

export function usePrivateLibrarySubtitles(assetId: string) {
  const [state, setState] = useState<SubtitleState>({ assetId, tracks: [], selectedId: '', error: '', loading: true });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ assetId, tracks: [], selectedId: '', error: '', loading: true });
    void loadMediaAssetSubtitles(assetId, controller.signal).then((tracks) => {
      if (!controller.signal.aborted) setState({ assetId, tracks, selectedId: '', error: '', loading: false });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ assetId, tracks: [], selectedId: '', error: 'Saved subtitles could not be loaded.', loading: false });
    });
    return () => controller.abort();
  }, [assetId, revision]);

  const current = state.assetId === assetId ? state : null;
  const selected = current?.tracks.find((track) => track.id === current.selectedId);
  return {
    tracks: current?.tracks ?? [], selectedId: selected?.id ?? '', loading: current?.loading ?? true,
    error: current?.error ?? '', trackUrl: selected ? mediaLibrarySubtitleTrackPath(assetId, selected.id) : null,
    select: (id: string) => setState((previous) => previous.assetId === assetId &&
      (id === '' || previous.tracks.some((track) => track.id === id)) ? { ...previous, selectedId: id, error: '' } : previous),
    trackFailed: () => setState((previous) => previous.assetId === assetId
      ? { ...previous, selectedId: '', error: 'The saved subtitle track could not be loaded.' } : previous),
    retry: () => setRevision((value) => value + 1),
  };
}
