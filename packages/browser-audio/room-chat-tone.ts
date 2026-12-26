export function unlockRoomChatAudio(current: AudioContext | null): AudioContext | null {
  try {
    if (typeof AudioContext === 'undefined') return current;
    const context = current ?? new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    return context;
  } catch {
    return current;
  }
}

export function playRoomChatTone(context: AudioContext | null): void {
  if (!context || context.state !== 'running') return;
  try {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.frequency.value = 660;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.16);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  } catch {
    // Audio may be unavailable or suspended by the platform.
  }
}
