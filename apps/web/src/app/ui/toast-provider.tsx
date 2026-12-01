'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ToastViewport, type ToastKind, type ToastNotice } from './toast-viewport';

type ToastInput = {
  kind: ToastKind;
  title: string;
  description?: string;
  durationMs?: number | null;
};

type ShowToast = (input: ToastInput) => void;

const ToastContext = createContext<ShowToast | null>(null);
const MAX_VISIBLE_TOASTS = 4;
const DEFAULT_DURATION_MS = 8_000;
const MAX_DURATION_MS = 12_000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastNotice[]>([]);
  const itemsRef = useRef(items);
  const nextIdRef = useRef(0);
  const timersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => { itemsRef.current = items; }, [items]);

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) clearTimeout(timer);
    timersRef.current.delete(id);
    const next = itemsRef.current.filter((item) => item.id !== id);
    itemsRef.current = next;
    setItems(next);
  }, []);

  const showToast = useCallback((input: ToastInput) => {
    const title = input.title.trim();
    if (!title) return;
    const id = `toast-${Date.now()}-${nextIdRef.current++}`;
    const notice: ToastNotice = {
      id,
      kind: input.kind,
      title,
      description: input.description?.trim() || undefined,
    };
    const next = [...itemsRef.current, notice];
    const removed = next.splice(0, Math.max(0, next.length - MAX_VISIBLE_TOASTS));
    for (const oldItem of removed) {
      const timer = timersRef.current.get(oldItem.id);
      if (timer !== undefined) clearTimeout(timer);
      timersRef.current.delete(oldItem.id);
    }
    itemsRef.current = next;
    setItems(next);

    const duration = input.durationMs === undefined
      ? input.kind === 'error' ? null : DEFAULT_DURATION_MS
      : input.durationMs;
    if (duration !== null) {
      const boundedDuration = Number.isFinite(duration)
        ? Math.max(1_500, Math.min(duration, MAX_DURATION_MS))
        : DEFAULT_DURATION_MS;
      timersRef.current.set(id, setTimeout(() => dismiss(id), boundedDuration));
    }
  }, [dismiss]);

  useEffect(() => () => {
    for (const timer of timersRef.current.values()) clearTimeout(timer);
    timersRef.current.clear();
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <ToastViewport items={items} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast(): ShowToast {
  const showToast = useContext(ToastContext);
  if (!showToast) throw new Error('useToast must be used within ToastProvider.');
  return showToast;
}
