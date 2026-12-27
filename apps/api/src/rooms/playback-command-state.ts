import type { PlaybackCommand, PlaybackSnapshot } from './playback-contracts.js';

/** A load always resets playback, and seeking during playback changes its clock. */
export function isPlaybackCommandSatisfied(current: PlaybackSnapshot, command: PlaybackCommand): boolean {
  switch (command.command) {
    case 'play': return current.isPlaying;
    case 'pause': return !current.isPlaying;
    case 'rate': return current.playbackRate === command.playbackRate;
    case 'loop': return current.loop === command.loop;
    case 'seek': return !current.isPlaying && current.positionMs === command.positionMs;
    case 'load': return false;
  }
}
