'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { roomMediaAssetIdFromPlaybackUrl } from '../../../../../../packages/contracts/room-media';
import {
  readSharedSubtitleTracksResponse,
  roomMediaSubtitleTrackPath,
  roomMediaSubtitlesPath,
  type SharedSubtitleTrack,
} from '../../../../../../packages/contracts/subtitles';

type TrackState = { assetId: string | null; items: SharedSubtitleTrack[] };
type Selection = { assetId: string; subtitleId: string } | null;

function responseError(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const message = (value as Record<string, unknown>).message;
  return typeof message === 'string' && message.length > 0 && message.length <= 240 ? message : null;
}

export function useRoomSharedSubtitles(roomId: string, playbackUrl: string | null) {
  const assetId = useMemo(() => roomMediaAssetIdFromPlaybackUrl(playbackUrl, roomId), [playbackUrl, roomId]);
  const [trackState, setTrackState] = useState<TrackState>({ assetId: null, items: [] });
  const [loadingAssetId, setLoadingAssetId] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{ assetId: string | null; message: string }>({ assetId: null, message: '' });
  const [selection, setSelection] = useState<Selection>(null);
  const tracks = trackState.assetId === assetId ? trackState.items : [];
  const selectedTrackId = selection?.assetId === assetId ? selection.subtitleId : '';
  const selectedTrack = tracks.find((track) => track.id === selectedTrackId) ?? null;
  const loading = Boolean(assetId && loadingAssetId === assetId);
  const error = errorState.assetId === assetId ? errorState.message : '';
  const trackUrl = assetId && selectedTrackId
    ? roomMediaSubtitleTrackPath(roomId, assetId, selectedTrackId)
    : null;

  useEffect(() => {
    if (!assetId) {
      setTrackState({ assetId: null, items: [] });
      setLoadingAssetId(null);
      setErrorState({ assetId: null, message: '' });
      return;
    }
    const controller = new AbortController();
    let current = true;
    setTrackState({ assetId, items: [] });
    setLoadingAssetId(assetId);
    setErrorState({ assetId, message: '' });
    void (async () => {
      try {
        const response = await fetch(roomMediaSubtitlesPath(roomId, assetId), {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal,
        });
        let payload: unknown = null;
        try { payload = await response.json(); }
        catch {
          if (response.ok) throw new Error('The room subtitle list returned an unexpected response.');
        }
        if (!response.ok) throw new Error(responseError(payload) ?? 'Shared subtitles are unavailable for this room media.');
        const result = readSharedSubtitleTracksResponse(payload);
        if (!result) throw new Error('The room subtitle list returned an unexpected response.');
        if (current) setTrackState({ assetId, items: result.items });
      } catch (cause) {
        if (!current || controller.signal.aborted) return;
        setErrorState({
          assetId,
          message: cause instanceof Error ? cause.message : 'Shared subtitles could not be loaded.',
        });
      } finally {
        if (current) setLoadingAssetId((value) => value === assetId ? null : value);
      }
    })();
    return () => {
      current = false;
      controller.abort();
    };
  }, [assetId, roomId]);

  const selectTrack = useCallback((subtitleId: string) => {
    if (!assetId || !tracks.some((track) => track.id === subtitleId)) return;
    setSelection({ assetId, subtitleId });
  }, [assetId, tracks]);

  const clearSelection = useCallback(() => setSelection(null), []);

  return {
    assetId,
    available: assetId !== null,
    tracks,
    selectedTrack,
    selectedTrackId,
    trackUrl,
    loading,
    error,
    selectTrack,
    clearSelection,
  };
}
