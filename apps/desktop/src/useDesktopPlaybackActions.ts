import type { PlaybackSource } from './desktop-playback-contracts';
import { useDesktopLocalMedia } from './useDesktopLocalMedia';
import { useDesktopPlaybackController } from './useDesktopPlaybackController';

type PlaybackRoom = ReturnType<typeof useDesktopPlaybackController>;
type PlaybackMedia = ReturnType<typeof useDesktopLocalMedia>;

export function useDesktopPlaybackActions({ room, media }: { room: PlaybackRoom; media: PlaybackMedia }) {
  async function onSharedPlay() {
    if (media.localPlayerReady) media.playForSharedCommand();
    const result = await room.sendCommand('play');
    if (result === 'failed') media.pauseLocalVideo();
    return result;
  }

  async function onSharedPause() {
    media.pauseLocalVideo();
    const current = room.getPlaybackSnapshot();
    if (!current) return;
    const position = media.videoRef.current?.currentTime ?? room.getExpectedPositionSeconds() ?? current.positionMs / 1_000;
    const positionMs = Math.max(0, Math.min(604_800_000, Math.round(position * 1_000)));
    const persisted = await room.sendCommand('seek', { positionMs });
    if (persisted === 'success') await room.sendCommand('pause');
  }

  async function commitSeek() {
    if (!room.playback || room.seekDraft === null) return;
    const target = Math.max(0, Math.min(604_800_000, Math.round(room.seekDraft * 1_000)));
    if (media.localPlayerReady) media.seekLocalVideo(target / 1_000);
    await room.sendCommand('seek', { positionMs: target });
  }

  async function playNext() {
    const result = await room.playNext();
    if (result === 'failed') media.pauseLocalVideo();
  }

  function shareLocalFile(source: PlaybackSource, title: string) {
    return room.sendCommand('load', { source, title });
  }

  return { onSharedPlay, onSharedPause, commitSeek, playNext, shareLocalFile };
}
