export type DocumentPerformanceMetrics = {
  navigation: {
    timeToFirstByteMs: number | null;
    domContentLoadedMs: number | null;
    loadMs: number | null;
  };
  firstContentfulPaintMs: number | null;
  largestContentfulPaintMs: number | null;
  cumulativeLayoutShift: number | null;
};

type LayoutShiftEntry = PerformanceEntry & { value: number; hadRecentInput: boolean };

export class LayoutShiftWindow {
  private first = 0;
  private last = 0;
  private current = 0;
  private maximum = 0;
  private started = false;

  add(entry: LayoutShiftEntry): void {
    if (entry.hadRecentInput || !Number.isFinite(entry.value) || entry.value < 0) return;
    if (!this.started || entry.startTime - this.last >= 1_000 || entry.startTime - this.first >= 5_000) {
      this.first = entry.startTime;
      this.current = 0;
      this.started = true;
    }
    this.last = entry.startTime;
    this.current += entry.value;
    this.maximum = Math.max(this.maximum, this.current);
  }

  value(): number { return this.maximum; }
}

export function readDocumentTimings(): DocumentPerformanceMetrics {
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const elapsed = (end: number | undefined): number | null =>
    navigation && end && end >= navigation.startTime ? Math.round(end - navigation.startTime) : null;
  const paint = performance.getEntriesByName('first-contentful-paint', 'paint')[0];
  return {
    navigation: {
      timeToFirstByteMs: elapsed(navigation?.responseStart),
      domContentLoadedMs: elapsed(navigation?.domContentLoadedEventEnd),
      loadMs: elapsed(navigation?.loadEventEnd),
    },
    firstContentfulPaintMs: paint ? Math.round(paint.startTime) : null,
    largestContentfulPaintMs: null,
    cumulativeLayoutShift: null,
  };
}

export function observeDocumentPerformance(update: (metrics: DocumentPerformanceMetrics) => void): () => void {
  const metrics = readDocumentTimings();
  const observers: PerformanceObserver[] = [];
  const shifts = new LayoutShiftWindow();
  const publish = () => {
    const timings = readDocumentTimings();
    update({ ...timings, largestContentfulPaintMs: metrics.largestContentfulPaintMs,
      cumulativeLayoutShift: metrics.cumulativeLayoutShift });
  };
  const supported = typeof PerformanceObserver === 'undefined' ? [] : PerformanceObserver.supportedEntryTypes ?? [];
  const observe = (type: string, consume: (entries: PerformanceEntry[]) => void) => {
    if (!supported.includes(type)) return false;
    const observer = new PerformanceObserver((list) => {
      consume(list.getEntries());
      publish();
    });
    try {
      observer.observe({ type, buffered: true });
      observers.push(observer);
      return true;
    } catch {
      observer.disconnect();
      return false;
    }
  };
  observe('largest-contentful-paint', (entries) => {
    for (const entry of entries) metrics.largestContentfulPaintMs = Math.round(entry.startTime);
  });
  const tracksLayoutShift = observe('layout-shift', (entries) => {
    for (const entry of entries) shifts.add(entry as LayoutShiftEntry);
    metrics.cumulativeLayoutShift = Math.round(shifts.value() * 1000) / 1000;
  });
  if (tracksLayoutShift) metrics.cumulativeLayoutShift = 0;
  window.addEventListener('load', publish);
  publish();
  return () => {
    window.removeEventListener('load', publish);
    for (const observer of observers) observer.disconnect();
  };
}
