'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { roomMediaAssetIdFromPlaybackUrl } from '../../../../../../packages/contracts/room-media';
import {
  readSharedSubtitleTracksResponse,
  roomMediaSubtitleTrackPath,
  roomMediaSubtitlesPath,
  roomQueueSubtitleTrackPath,
  roomQueueSubtitlesPath,
  type SharedSubtitleTrack,
} from '../../../../../../packages/contracts/subtitles';

type SubtitleTarget = { kind: 'asset' | 'queue'; id: string };
type TrackState = { key: string | null; items: SharedSubtitleTrack[] };
type Selection = { key: string; subtitleId: string } | null;

function responseError(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const message = (value as Record<string, unknown>).message;
  return typeof message === 'string' && message.length > 0 && message.length <= 240 ? message : null;
}

export function useRoomSharedSubtitles(roomId: string, playbackUrl: string | null, queueItemId: string | null) {
  const assetId = useMemo(() => roomMediaAssetIdFromPlaybackUrl(playbackUrl, roomId), [playbackUrl, roomId]);
  const target = useMemo<SubtitleTarget | null>(() => {
    if (assetId) return { kind: 'asset', id: assetId };
    if (playbackUrl && queueItemId) return { kind: 'queue', id: queueItemId };
    return null;
  }, [assetId, playbackUrl, queueItemId]);
  const key = target ? `${target.kind}:${target.id}` : null;
  const [trackState, setTrackState] = useState<TrackState>({ key: null, items: [] });
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{ key: string | null; message: string }>({ key: null, message: '' });
  const [selection, setSelection] = useState<Selection>(null);
  const [revision, setRevision] = useState(0);
  const tracks = trackState.key === key ? trackState.items : [];
  const selectedTrack = selection?.key === key ? tracks.find((track) => track.id === selection.subtitleId) ?? null : null;
  const selectedTrackId = selectedTrack?.id ?? '';
  const loading = Boolean(key && loadingKey === key);
  const error = errorState.key === key ? errorState.message : '';
  const trackUrl = target && selectedTrackId
    ? target.kind === 'asset'
      ? roomMediaSubtitleTrackPath(roomId, target.id, selectedTrackId)
      : roomQueueSubtitleTrackPath(roomId, target.id, selectedTrackId)
    : null;

  useEffect(() => {
    if (!target || !key) {
      setTrackState({ key: null, items: [] });
      setLoadingKey(null);
      setErrorState({ key: null, message: '' });
      return;
    }
    const controller = new AbortController();
    let current = true;
    setTrackState((previous) => previous.key === key ? previous : { key, items: [] });
    setLoadingKey(key);
    setErrorState({ key, message: '' });
    void (async () => {
      try {
        const path = target.kind === 'asset'
          ? roomMediaSubtitlesPath(roomId, target.id)
          : roomQueueSubtitlesPath(roomId, target.id);
        const response = await fetch(path, {
          method: 'GET', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        });
        let payload: unknown = null;
        try { payload = await response.json(); }
        catch {
          if (response.ok) throw new Error('The room subtitle list returned an unexpected response.');
        }
        if (!response.ok) throw new Error(responseError(payload) ?? 'Shared subtitles are unavailable for this media.');
        const result = readSharedSubtitleTracksResponse(payload);
        if (!result) throw new Error('The room subtitle list returned an unexpected response.');
        if (current) setTrackState({ key, items: result.items });
      } catch (cause) {
        if (!current || controller.signal.aborted) return;
        setErrorState({ key, message: cause instanceof Error ? cause.message : 'Shared subtitles could not be loaded.' });
      } finally {
        if (current) setLoadingKey((value) => value === key ? null : value);
      }
    })();
    return () => {
      current = false;
      controller.abort();
    };
  }, [key, revision, roomId, target]);

  const selectTrack = useCallback((subtitleId: string) => {
    if (!key || !tracks.some((track) => track.id === subtitleId)) return;
    setSelection({ key, subtitleId });
  }, [key, tracks]);
  const clearSelection = useCallback(() => setSelection(null), []);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  return {
    queueItemId: target?.kind === 'queue' ? target.id : null,
    available: target !== null,
    tracks, selectedTrack, selectedTrackId, trackUrl, loading, error, selectTrack, clearSelection, refresh,
  };
}
