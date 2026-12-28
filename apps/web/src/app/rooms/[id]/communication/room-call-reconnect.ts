const MAX_RECONNECT_DELAY_MS = 30_000;

/** Wait for connectivity before retrying a call, with jitter to spread reconnects. */
export function scheduleRoomCallReconnect(delayMs: number, reconnect: () => void): () => void {
  let timer: number | null = null;
  let disposed = false;

  function clearTimer() {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
  }

  function schedule() {
    clearTimer();
    if (disposed || !navigator.onLine) return;
    const delay = delayMs <= 0 ? 0 : Math.min(MAX_RECONNECT_DELAY_MS, delayMs * (0.75 + Math.random() * 0.5));
    timer = window.setTimeout(() => {
      timer = null;
      if (!disposed && navigator.onLine) reconnect();
    }, delay);
  }

  window.addEventListener('online', schedule);
  window.addEventListener('offline', clearTimer);
  schedule();
  return () => {
    disposed = true;
    clearTimer();
    window.removeEventListener('online', schedule);
    window.removeEventListener('offline', clearTimer);
  };
}
