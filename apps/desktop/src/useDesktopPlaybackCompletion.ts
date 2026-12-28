import { invoke } from '@tauri-apps/api/core';
import { useCallback, useRef } from 'react';
import { MAX_PLAYBACK_POSITION_MS } from '../../../packages/contracts/room-playback-completion';
import type { PlaybackResponse, PlaybackSnapshot } from './desktop-playback-contracts';

export function useDesktopPlaybackCompletion({
  roomId, isOwner, getPlaybackSnapshot, acceptPlayback, loadPlayback, loadQueue, pause, setError,
}: {
  roomId: string;
  isOwner: boolean;
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  acceptPlayback(result: PlaybackResponse, sentAt: number, receivedAt: number): void;
  loadPlayback(): Promise<void>;
  loadQueue(): Promise<void>;
  pause(): Promise<unknown>;
  setError(message: string): void;
}) {
  const pending = useRef<string | null>(null);
  return useCallback(async (revision: number | undefined, durationSeconds: number) => {
    const current = getPlaybackSnapshot();
    const positionMs = Math.round(durationSeconds * 1_000);
    if (!isOwner || revision === undefined || !current || current.revision !== revision ||
      !current.isPlaying || current.loop || current.streamSessionId || !Number.isFinite(durationSeconds) ||
      durationSeconds <= 0 || !Number.isSafeInteger(positionMs) || positionMs > MAX_PLAYBACK_POSITION_MS) return;
    const key = `${roomId}:${revision}`;
    if (pending.current === key) return;
    pending.current = key;
    try {
      const sentAt = Date.now();
      const result = await invoke<PlaybackResponse>('desktop_complete_playback', {
        roomId, requestId: crypto.randomUUID(), expectedRevision: revision, positionMs,
      });
      if (!result.playback) throw new Error('Playback completion returned no snapshot.');
      acceptPlayback(result, sentAt, Date.now());
      void loadQueue().catch(() => undefined);
    } catch (error: unknown) {
      const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : null;
      const message = typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'
        ? error.message : 'Could not confirm playback completion.';
      if (status === 401 || status === 403 || status === 404) {
        setError(message);
        return;
      }
      try {
        await loadPlayback();
        const latest = getPlaybackSnapshot();
        if (latest?.revision === revision && latest.isPlaying && !latest.loop && !latest.streamSessionId) {
          await pause();
          setError(message);
        }
      } catch {
        setError('Could not confirm playback completion. Refresh the room before retrying.');
      }
    } finally {
      if (pending.current === key) pending.current = null;
    }
  }, [roomId, isOwner, getPlaybackSnapshot, acceptPlayback, loadPlayback, loadQueue, pause, setError]);
}
