import { useCallback } from 'react';
import { loadDesktopPrivateSubtitleContent, loadDesktopPrivateSubtitles } from './desktop-private-playback-client';
import { useDesktopSavedSubtitleSelection } from './useDesktopSavedSubtitleSelection';

export function useDesktopPrivateSubtitles(capability: string | null, libraryRevision = 0) {
  const loadList = useCallback(() => capability ? loadDesktopPrivateSubtitles(capability) : Promise.resolve(null), [capability]);
  const loadContent = useCallback((id: string) => capability
    ? loadDesktopPrivateSubtitleContent(capability, id) : Promise.resolve(null), [capability]);
  return useDesktopSavedSubtitleSelection(capability, loadList, loadContent, libraryRevision);
}
