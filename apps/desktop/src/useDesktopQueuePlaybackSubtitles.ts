import { useCallback } from 'react';
import { listDesktopQueueSubtitles, loadDesktopQueueSubtitleContent } from './desktop-queue-subtitles-client';
import { useDesktopSavedSubtitleSelection } from './useDesktopSavedSubtitleSelection';

export function useDesktopQueuePlaybackSubtitles(roomId: string, itemId: string | null, accountId: string, revision: number) {
  const key = itemId ? `${accountId}:${roomId}:${itemId}` : null;
  const loadList = useCallback(() => itemId
    ? listDesktopQueueSubtitles(roomId, itemId, accountId) : Promise.resolve(null), [roomId, itemId, accountId]);
  const loadContent = useCallback((id: string) => itemId
    ? loadDesktopQueueSubtitleContent(roomId, itemId, accountId, id) : Promise.resolve(null), [roomId, itemId, accountId]);
  return useDesktopSavedSubtitleSelection(key, loadList, loadContent, revision);
}
