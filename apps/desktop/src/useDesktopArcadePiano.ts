import { useEffect, useRef, useState } from 'react';
import type { RoomActivityState } from '../../../packages/contracts/room-activities';

type PianoState = Extract<RoomActivityState, { type: 'piano' }>;

export function useDesktopArcadePiano(state: PianoState | null, accountId: string) {
  const context = useRef<AudioContext | null>(null);
  const lastSequence = useRef<number | null>(null);
  const [enabled, setEnabled] = useState(false);

  async function enable() {
    try {
      const audio = context.current ?? new AudioContext();
      context.current = audio;
      await audio.resume();
      setEnabled(audio.state === 'running');
    } catch { setEnabled(false); }
  }
  function play(pitch: number) {
    const audio = context.current;
    if (!audio || audio.state !== 'running') return;
    const start = audio.currentTime;
    const fundamental = 440 * 2 ** ((pitch - 69) / 12);
    const decay = 2.3 * 2 ** ((60 - pitch) / 36);
    for (const [ratio, level, duration] of [
      [1, .115, decay], [1.002, .036, decay * .86], [2.001, .056, decay * .54],
      [3.005, .027, decay * .33], [4.014, .012, .19], [6.04, .008, .07],
    ] as const) {
      const voice = audio.createOscillator(), envelope = audio.createGain();
      voice.frequency.value = fundamental * ratio;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(level, start + .005);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
      voice.connect(envelope).connect(audio.destination);
      voice.start(start); voice.stop(start + duration);
      voice.onended = () => { voice.disconnect(); envelope.disconnect(); };
    }
  }
  useEffect(() => {
    if (!state) { lastSequence.current = null; return; }
    if (lastSequence.current === null) {
      lastSequence.current = Math.max(0, ...state.notes.map((note) => note.sequence));
      return;
    }
    const previous = lastSequence.current;
    for (const note of state.notes) {
      if (note.sequence > previous && note.playerId !== accountId) play(note.pitch);
    }
    lastSequence.current = Math.max(previous, ...state.notes.map((note) => note.sequence));
  }, [state, accountId]);
  useEffect(() => () => { if (context.current) void context.current.close(); }, []);
  return { enabled, enable, play };
}
