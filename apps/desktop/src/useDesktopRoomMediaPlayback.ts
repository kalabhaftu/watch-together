import { useCallback, useEffect, useState } from 'react';
import { roomMediaAssetIdFromPlaybackUrl } from '../../../packages/contracts/room-media';
import { closeDesktopPrivatePlayback, openDesktopRoomMediaPlayback, type DesktopPrivatePlaybackAccess } from './desktop-private-playback-client';
import { useDesktopPrivateSubtitles } from './useDesktopPrivateSubtitles';

export function useDesktopRoomMediaPlayback(roomId: string, sourceUrl: string | null, accountId: string) {
  const assetId = roomMediaAssetIdFromPlaybackUrl(sourceUrl, roomId);
  const [access, setAccess] = useState<{ assetId: string; roomId: string; accountId: string; value: DesktopPrivatePlaybackAccess } | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [originalCapability, setOriginalCapability] = useState<string | null>(null);
  const current = access?.assetId === assetId && access.roomId === roomId && access.accountId === accountId ? access.value : null;
  const fallbackToOriginal = useCallback(() => {
    if (!current?.hlsUrl || !current.originalAvailable || originalCapability === current.capability) return false;
    setOriginalCapability(current.capability);
    return true;
  }, [current, originalCapability]);
  const subtitles = useDesktopPrivateSubtitles(current?.capability ?? null);

  useEffect(() => {
    let active = true;
    let capability: string | null = null;
    setAccess(null);
    setError('');
    if (assetId) {
      void openDesktopRoomMediaPlayback(roomId, assetId, accountId).then((result) => {
        capability = result.capability;
        if (!active) { void closeDesktopPrivatePlayback(result.capability).catch(() => undefined); return; }
        setAccess({ assetId, roomId, accountId, value: result });
      }).catch(() => { if (active) setError('Room video could not be opened. Check your room access and try again.'); });
    }
    return () => {
      active = false;
      if (capability) void closeDesktopPrivatePlayback(capability).catch(() => undefined);
    };
  }, [roomId, assetId, accountId, revision]);

  const url = current ? (originalCapability === current.capability && current.originalAvailable
    ? current.url : current.hlsUrl ?? (current.originalAvailable ? current.url : null)) : null;
  return { isRoomMedia: Boolean(assetId), access: current, url, fallbackToOriginal, error, retry: () => setRevision((value) => value + 1), subtitles };
}

export type DesktopRoomMediaSubtitles = ReturnType<typeof useDesktopPrivateSubtitles>;
