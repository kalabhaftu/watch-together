'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage } from './room-chat-contracts';

const KEY = 'watch.room-chat-sound.v1';

export function useRoomChatSoundPreference() {
  const [enabled, setEnabled] = useState(false);
  const context = useRef<AudioContext | null>(null);

  useEffect(() => {
    try { setEnabled(localStorage.getItem(KEY) === 'true'); } catch { /* Storage may be unavailable. */ }
  }, []);

  const unlock = useCallback(() => {
    try {
      if (typeof AudioContext === 'undefined') return;
      context.current ??= new AudioContext();
      if (context.current.state === 'suspended') void context.current.resume().catch(() => {});
    } catch { /* Browser audio may be unavailable. */ }
  }, []);

  const changeEnabled = useCallback((value: boolean) => {
    setEnabled(value);
    if (value) unlock();
    try { localStorage.setItem(KEY, String(value)); } catch { /* Preference remains in memory. */ }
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

  useEffect(() => () => { void context.current?.close().catch(() => {}); context.current = null; }, []);
  return { enabled, changeEnabled, context };
}

export function useRoomChatSound(roomId: string, messages: ChatMessage[], accountId: string | null | undefined,
  live: boolean, preference: ReturnType<typeof useRoomChatSoundPreference>) {
  const baseline = useRef<{ room: string; sequence: number } | null>(null);
  const wasLive = useRef(false);
  const { enabled, context } = preference;

  useEffect(() => {
    const sequence = messages.reduce((max, item) => Math.max(max, item.sequence), 0);
    const previous = baseline.current;
    baseline.current = { room: roomId, sequence: Math.max(previous?.room === roomId ? previous.sequence : 0, sequence) };
    const alreadyLive = wasLive.current;
    wasLive.current = live;
    if (!enabled || !live || !alreadyLive || !accountId || !previous || previous.room !== roomId || document.visibilityState !== 'hidden' ||
      !messages.some((item) => item.sequence > previous.sequence && item.sender.userId !== accountId && !item.deletedAt)) return;
    const audio = context.current;
    if (!audio || audio.state !== 'running') return;
    try {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const now = audio.currentTime;
      oscillator.frequency.value = 660;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.16);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    } catch { /* Audio restrictions can prevent playback. */ }
  }, [accountId, context, enabled, live, messages, roomId]);
}
