import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomMessage } from './useDesktopRoomChatHistory';

const KEY = 'watch.room-chat-sound.v1';

export function useDesktopRoomChatSound(roomId: string, accountId: string, messages: RoomMessage[]) {
  const [enabled, setEnabled] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const baseline = useRef({ roomId, sequence: 0 });
  const pending = useRef(false);

  useEffect(() => {
    try { setEnabled(localStorage.getItem(KEY) === 'true'); } catch { /* Storage may be unavailable. */ }
  }, []);

  const unlock = useCallback(() => {
    try {
      if (typeof AudioContext === 'undefined') return;
      audio.current ??= new AudioContext();
      if (audio.current.state === 'suspended') void audio.current.resume().catch(() => {});
    } catch { /* Audio may be unavailable. */ }
  }, []);

  const changeEnabled = useCallback((value: boolean) => {
    setEnabled(value);
    if (value) unlock();
    try { localStorage.setItem(KEY, String(value)); } catch { /* Keep the in-memory preference. */ }
  }, [unlock]);

  useEffect(() => {
    if (!enabled) return;
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [enabled, unlock]);

  const markNew = useCallback(() => {
    pending.current = enabled && document.visibilityState === 'hidden';
  }, [enabled]);
  const clearPending = useCallback(() => { pending.current = false; }, []);

  useEffect(() => {
    const previous = baseline.current;
    const sequence = messages.reduce((max, item) => Math.max(max, item.sequence), 0);
    baseline.current = { roomId, sequence: previous.roomId === roomId ? Math.max(previous.sequence, sequence) : sequence };
    if (previous.roomId !== roomId || sequence <= previous.sequence) return;
    const shouldPlay = pending.current && enabled && document.visibilityState === 'hidden' &&
      messages.some((item) => item.sequence > previous.sequence && item.sender.userId.toLowerCase() !== accountId.toLowerCase() && !item.deletedAt);
    pending.current = false;
    const context = audio.current;
    if (!shouldPlay || !context || context.state !== 'running') return;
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
    } catch { /* Browser audio restrictions can prevent playback. */ }
  }, [accountId, enabled, messages, roomId]);

  useEffect(() => () => { void audio.current?.close().catch(() => {}); audio.current = null; }, []);
  return { enabled, changeEnabled, markNew, clearPending };
}
