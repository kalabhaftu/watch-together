'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type Options = {
  disabled: boolean;
  setMicrophoneMuted: (muted: boolean) => Promise<boolean>;
};

export function useRoomPushToTalk({ disabled, setMicrophoneMuted }: Options) {
  const [enabled, setEnabled] = useState(false);
  const [held, setHeld] = useState(false);
  const [changingMode, setChangingMode] = useState(false);
  const [pendingAction, setPendingAction] = useState<'muting' | 'unmuting' | null>(null);
  const [muteFailed, setMuteFailed] = useState(false);
  const heldRef = useRef(false);
  const holdGenerationRef = useRef(0);
  const modeGenerationRef = useRef(0);
  const mountedRef = useRef(true);
  const setMutedRef = useRef(setMicrophoneMuted);
  setMutedRef.current = setMicrophoneMuted;

  const endHold = useCallback((mute: boolean) => {
    if (!heldRef.current) return;
    heldRef.current = false;
    holdGenerationRef.current += 1;
    const generation = holdGenerationRef.current;
    if (mountedRef.current) {
      setHeld(false);
      if (mute) {
        setPendingAction('muting');
        setMuteFailed(false);
      }
    }
    if (mute) {
      void setMutedRef.current(true).then((succeeded) => {
        if (!mountedRef.current || generation !== holdGenerationRef.current) return;
        setPendingAction(null);
        setMuteFailed(!succeeded);
      }).catch(() => {
        if (!mountedRef.current || generation !== holdGenerationRef.current) return;
        setPendingAction(null);
        setMuteFailed(true);
      });
    }
  }, []);

  const startHolding = useCallback(() => {
    if (!enabled || disabled || changingMode || heldRef.current) return;
    heldRef.current = true;
    const generation = ++holdGenerationRef.current;
    setHeld(true);
    setPendingAction('unmuting');
    setMuteFailed(false);
    void setMutedRef.current(false).then((succeeded) => {
      if (generation !== holdGenerationRef.current || !heldRef.current) return;
      if (!mountedRef.current) return;
      setPendingAction(null);
      if (!succeeded) endHold(true);
    }).catch(() => {
      if (generation === holdGenerationRef.current && heldRef.current) endHold(true);
    });
  }, [changingMode, disabled, enabled, endHold]);

  const stopHolding = useCallback(() => endHold(true), [endHold]);

  const toggleMode = useCallback(async () => {
    if (disabled || changingMode) return;
    const nextEnabled = !enabled;
    const generation = ++modeGenerationRef.current;
    setChangingMode(true);
    endHold(false);
    setPendingAction('muting');
    setMuteFailed(false);
    let muted = false;
    try {
      muted = await setMutedRef.current(true);
    } catch {
      muted = false;
    }
    if (!mountedRef.current || generation !== modeGenerationRef.current) return;
    setPendingAction(null);
    setMuteFailed(!muted);
    if (muted) setEnabled(nextEnabled);
    setChangingMode(false);
  }, [changingMode, disabled, enabled, endHold]);

  useEffect(() => {
    if (disabled && heldRef.current) endHold(true);
  }, [disabled, endHold]);

  useEffect(() => {
    const release = () => endHold(true);
    const visibilityChange = () => {
      if (document.visibilityState !== 'visible') release();
    };
    mountedRef.current = true;
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', visibilityChange);
    return () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', visibilityChange);
      mountedRef.current = false;
      modeGenerationRef.current += 1;
      release();
    };
  }, [endHold]);

  return { enabled, held, changingMode, pendingAction, muteFailed, toggleMode, startHolding, stopHolding };
}
