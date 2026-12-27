import { useDesktopSavedSubtitles } from './useDesktopSavedSubtitles';

export function useDesktopLibrarySubtitles(assetId: string, accountId: string, onChanged: () => void) {
  return useDesktopSavedSubtitles(assetId, accountId, onChanged);
}
