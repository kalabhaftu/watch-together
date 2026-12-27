import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { DesktopToastNotice, ShowDesktopToast } from './desktop-toast-contract';
import { DesktopToastViewport } from './DesktopToastViewport';

const ToastContext = createContext<ShowDesktopToast | null>(null);
const MAX_VISIBLE = 4;
const DEFAULT_DURATION = 8_000;

export function DesktopToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<DesktopToastNotice[]>([]);
  const current = useRef<DesktopToastNotice[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) clearTimeout(timer);
    timers.current.delete(id);
    current.current = current.current.filter((item) => item.id !== id);
    setItems(current.current);
  }, []);

  const show = useCallback<ShowDesktopToast>((input) => {
    const title = input.title.trim();
    if (!title) return;
    const id = ++nextId.current;
    const notice: DesktopToastNotice = { id, kind: input.kind, title, description: input.description?.trim() || undefined };
    const next = [...current.current, notice];
    for (const removed of next.splice(0, Math.max(0, next.length - MAX_VISIBLE))) {
      const timer = timers.current.get(removed.id);
      if (timer !== undefined) clearTimeout(timer);
      timers.current.delete(removed.id);
    }
    current.current = next;
    setItems(next);
    const duration = input.durationMs === undefined ? input.kind === 'error' ? null : DEFAULT_DURATION : input.durationMs;
    if (duration !== null) {
      const bounded = Number.isFinite(duration) ? Math.max(1_500, Math.min(duration, 12_000)) : DEFAULT_DURATION;
      timers.current.set(id, setTimeout(() => dismiss(id), bounded));
    }
  }, [dismiss]);

  useEffect(() => () => {
    for (const timer of timers.current.values()) clearTimeout(timer);
    timers.current.clear();
  }, []);

  return <ToastContext.Provider value={show}>{children}<DesktopToastViewport items={items} onDismiss={dismiss} /></ToastContext.Provider>;
}

export function useDesktopToast(): ShowDesktopToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useDesktopToast requires DesktopToastProvider.');
  return show;
}
