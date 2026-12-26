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
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = 440 * Math.pow(2, (pitch - 69) / 12);
    gain.gain.value = .12;
    oscillator.connect(gain); gain.connect(audio.destination);
    oscillator.start();
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .4);
    oscillator.stop(audio.currentTime + .4);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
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
