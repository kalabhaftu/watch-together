import { magnetSourceWithFileIndex, readMagnetSource } from '../../../../../../packages/contracts/magnet-source';
import type { PlaybackSnapshot } from '../../playback-contracts';

export async function shareRoomTorrentVideo(source: string, index: number,
  getPlaybackSnapshot: () => PlaybackSnapshot | null,
  load: (command: { command: 'load'; source: { kind: 'url'; url: string }; title: string }) => Promise<boolean>,
): Promise<boolean> {
  const current = getPlaybackSnapshot();
  if (current?.source.kind !== 'url' || readMagnetSource(current.source.url) !== source) return false;
  const url = magnetSourceWithFileIndex(source, index);
  return url ? load({ command: 'load', source: { kind: 'url', url }, title: current.title }) : false;
}
