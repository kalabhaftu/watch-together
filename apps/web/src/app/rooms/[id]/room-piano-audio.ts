let context: AudioContext | undefined;
const strikes = new EventTarget();

export function isRoomPianoAudioEnabled() {
  return context?.state === 'running';
}

export async function enableRoomPianoAudio(): Promise<boolean> {
  try {
    const audio = context ??= new AudioContext();
    if (audio.state !== 'running') await audio.resume();
    return audio.state === 'running';
  } catch { return false; }
}

export function observePiano(listener: (note: number) => void) {
  const handler = (event: Event) => listener((event as CustomEvent<number>).detail);
  strikes.addEventListener('note', handler);
  return () => strikes.removeEventListener('note', handler);
}

export function playRoomPianoNote(pitch: number) {
  strikes.dispatchEvent(new CustomEvent('note', { detail: pitch }));
  try {
    const audio = context;
    if (!audio || audio.state !== 'running') return;
    const start = audio.currentTime;
    const fundamental = 440 * 2 ** ((pitch - 69) / 12);
    const decay = 2.3 * 2 ** ((60 - pitch) / 36);
    for (const [ratio, level, duration] of [
      [1, .115, decay], [1.002, .036, decay * .86], [2.001, .056, decay * .54],
      [3.005, .027, decay * .33], [4.014, .012, .19], [6.04, .008, .07],
    ] as const) {
      const voice = audio.createOscillator();
      const envelope = audio.createGain();
      voice.frequency.value = fundamental * ratio;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(level, start + .005);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
      voice.connect(envelope).connect(audio.destination);
      voice.start(start);
      voice.stop(start + duration);
      voice.onended = () => { voice.disconnect(); envelope.disconnect(); };
    }
  } catch { /* Visual feedback remains available without Web Audio. */ }
}
