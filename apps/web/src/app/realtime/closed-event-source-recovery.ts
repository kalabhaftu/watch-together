const INITIAL_DELAY_MS = 1_000;
const MAX_DELAY_MS = 30_000;

/** Retry terminal EventSource failures. The browser handles CONNECTING retries itself. */
export function createClosedEventSourceRecovery() {
  let timer: number | null = null;
  let attempts = 0;
  let active: EventSource | null = null;

  function clearTimer() {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
  }

  return {
    watch(source: EventSource, reconnect: () => void) {
      active = source;
      source.addEventListener('open', () => {
        if (active !== source) return;
        clearTimer();
        attempts = 0;
      });
      source.addEventListener('error', () => {
        if (active !== source || source.readyState !== EventSource.CLOSED || timer !== null) return;
        const base = Math.min(MAX_DELAY_MS, INITIAL_DELAY_MS * 2 ** Math.min(attempts++, 5));
        const delay = Math.min(MAX_DELAY_MS, base * (0.75 + Math.random() * 0.5));
        timer = window.setTimeout(() => {
          timer = null;
          if (active === source) reconnect();
        }, delay);
      });
    },
    cancel() {
      clearTimer();
      attempts = 0;
      active = null;
    },
  };
}
