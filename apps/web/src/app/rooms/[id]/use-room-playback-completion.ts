'use client';

import { useCallback, useRef } from 'react';
import { MAX_PLAYBACK_POSITION_MS } from '../../../../../../packages/contracts/room-playback-completion';
import { readPlaybackResponse, type PlaybackResponse, type PlaybackSnapshot } from '../../playback-contracts';
import { requestPlaybackCommand } from '../../room-playback-request';
import { RoomRequestError } from '../../room-request';
import { playbackNowMs } from './playback-sync-clock';

export function useRoomPlaybackCompletion({
  roomId, isOwner, getPlaybackSnapshot, acceptPlayback, loadPlayback, loadQueue, pause, setMessage,
}: {
  roomId: string;
  isOwner: boolean;
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  acceptPlayback(result: PlaybackResponse, timing?: { sentAt: number; receivedAt: number }): void;
  loadPlayback(): Promise<void>;
  loadQueue(): Promise<void>;
  pause(command: { command: 'pause' }): Promise<boolean>;
  setMessage(message: string): void;
}) {
  const pending = useRef<string | null>(null);
  return useCallback(async (revision: number | undefined, durationSeconds: number) => {
    const current = getPlaybackSnapshot();
    if (!isOwner || revision === undefined || !current || current.revision !== revision ||
      !current.isPlaying || current.loop || current.streamSessionId ||
      !Number.isFinite(durationSeconds) || durationSeconds <= 0) return;
    const positionMs = Math.round(durationSeconds * 1_000);
    if (!Number.isSafeInteger(positionMs) || positionMs > MAX_PLAYBACK_POSITION_MS) return;
    const key = `${roomId}:${revision}`;
    if (pending.current === key) return;
    pending.current = key;
    const sentAt = playbackNowMs();
    try {
      const data = await requestPlaybackCommand(`/api/rooms/${encodeURIComponent(roomId)}/playback/complete`, {
        expectedRevision: revision, positionMs,
      });
      const result = readPlaybackResponse(data, roomId);
      if (!result?.playback) throw new RoomRequestError('Unexpected playback response.', 502);
      acceptPlayback(result, { sentAt, receivedAt: playbackNowMs() });
      void loadQueue().catch(() => undefined);
    } catch (error: unknown) {
      // A response may have been lost after the server advanced. Refresh before
      // pausing, and never pause a newer source or revision.
      if (error instanceof RoomRequestError && [401, 403, 404].includes(error.status)) {
        setMessage(error.message);
        return;
      }
      try {
        await loadPlayback();
        const latest = getPlaybackSnapshot();
        if (latest?.revision === revision && latest.isPlaying && !latest.loop && !latest.streamSessionId) {
          await pause({ command: 'pause' });
          setMessage(error instanceof Error ? error.message : 'Could not advance playback.');
        }
      } catch {
        setMessage('Could not confirm playback completion. Refresh the room before retrying.');
      }
    } finally {
      if (pending.current === key) pending.current = null;
    }
  }, [acceptPlayback, getPlaybackSnapshot, isOwner, loadPlayback, loadQueue, pause, roomId, setMessage]);
}
