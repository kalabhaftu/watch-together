import { PianoKeyboard } from '../../../packages/room-activities-ui/piano-keyboard';

export function DesktopRoomPiano({ disabled, onPlay }: { disabled: boolean; onPlay(pitch: number): void }) {
  return <PianoKeyboard disabled={disabled} onNote={onPlay} />;
}
