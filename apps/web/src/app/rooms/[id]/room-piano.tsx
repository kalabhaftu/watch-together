'use client';

import { useState } from 'react';
import { PianoKeyboard } from '../../../../../../packages/room-activities-ui/piano-keyboard';
import { enableRoomPianoAudio, isRoomPianoAudioEnabled, observePiano, playRoomPianoNote } from './room-piano-audio';
export { playRoomPianoNote } from './room-piano-audio';

export function RoomPiano({ disabled, onNote }: { disabled: boolean; onNote(pitch: number): void }) {
  const [audioError, setAudioError] = useState(false);
  function play(pitch: number) {
    if (disabled) return;
    if (isRoomPianoAudioEnabled()) playRoomPianoNote(pitch);
    else void enableRoomPianoAudio().then(enabled => {
      setAudioError(!enabled);
      if (enabled) playRoomPianoNote(pitch);
    });
    onNote(pitch);
  }
  return <>
    <PianoKeyboard disabled={disabled} onNote={play} subscribe={observePiano} />
    {audioError && <p role="status">Piano audio is unavailable. Check your browser audio settings and try a key again.</p>}
  </>;
}
