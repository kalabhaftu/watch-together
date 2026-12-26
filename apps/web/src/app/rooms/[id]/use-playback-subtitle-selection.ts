'use client';

import type { PlaybackSnapshot } from '../../playback-contracts';
import { playbackSourceKey } from '../../../../../../packages/contracts/room-playback';
import { useLocalSubtitleTrack } from './use-local-subtitle-track';
import { useRoomSharedSubtitles } from './use-room-shared-subtitles';

type PlaybackSubtitleSelectionInput = {
  roomId: string;
  playback: PlaybackSnapshot | null;
  isYouTubePlayback: boolean;
  mediaUrl: string | null;
};

export function usePlaybackSubtitleSelection({
  roomId,
  playback,
  isYouTubePlayback,
  mediaUrl,
}: PlaybackSubtitleSelectionInput) {
  const subtitleMediaKey = playback && !isYouTubePlayback
    ? `${playback.currentQueueItemId ?? ''}|${playbackSourceKey(playback.source)}|${playback.source.kind === 'local-file' ? mediaUrl ?? '' : ''}`
    : null;
  const local = useLocalSubtitleTrack(subtitleMediaKey);
  const shared = useRoomSharedSubtitles(
    roomId,
    !isYouTubePlayback && playback?.source.kind === 'url' ? playback.source.url : null,
    !isYouTubePlayback && playback?.source.kind === 'url' ? playback.currentQueueItemId : null,
  );
  const activeTrackUrl = local.trackUrl ?? shared.trackUrl;
  const activeTrackLabel = local.fileName || shared.selectedTrack?.label || '';

  function selectLocalFile(file: File) {
    shared.clearSelection();
    void local.selectFile(file);
  }

  function selectLocalUrl(url: string) {
    shared.clearSelection();
    return local.selectUrl(url);
  }

  function clear() {
    shared.clearSelection();
    local.clear();
  }

  function selectSharedTrack(subtitleId: string) {
    if (subtitleId) {
      local.clear();
      shared.selectTrack(subtitleId);
      return;
    }
    if (shared.selectedTrackId) local.clear();
    shared.clearSelection();
  }

  return {
    local,
    shared,
    activeTrackUrl,
    activeTrackLabel,
    hasSelectedTrack: Boolean(local.trackUrl || shared.selectedTrack),
    selectLocalFile,
    selectLocalUrl,
    clear,
    selectSharedTrack,
  };
}
