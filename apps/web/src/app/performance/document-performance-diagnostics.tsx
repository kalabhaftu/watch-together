'use client';

import { useEffect, useState } from 'react';
import { observeDocumentPerformance, type DocumentPerformanceMetrics } from './document-performance-metrics';

function milliseconds(value: number | null): string {
  return value === null ? 'Unavailable' : `${value} ms`;
}

export function DocumentPerformanceDiagnostics() {
  const [enabled, setEnabled] = useState(false);
  const [metrics, setMetrics] = useState<DocumentPerformanceMetrics | null>(null);
  useEffect(() => {
    if (!enabled) return;
    return observeDocumentPerformance(setMetrics);
  }, [enabled]);

  return (
    <section aria-labelledby="document-performance-title">
      <h2 id="document-performance-title">Browser performance</h2>
      <p className="fine-print">Measure this document locally. Navigation timings refer to the initial page load, including when you arrived here through in-app navigation. Rendering values are provisional and depend on browser support. Nothing is uploaded.</p>
      <button className="button-secondary" type="button" onClick={() => {
        setEnabled(!enabled);
        if (enabled) setMetrics(null);
      }}>{enabled ? 'Stop measurement' : 'Measure performance'}</button>
      {enabled && metrics && (
        <dl>
          <dt>Time to first byte</dt><dd>{milliseconds(metrics.navigation.timeToFirstByteMs)}</dd>
          <dt>Document content loaded</dt><dd>{milliseconds(metrics.navigation.domContentLoadedMs)}</dd>
          <dt>Document load</dt><dd>{milliseconds(metrics.navigation.loadMs)}</dd>
          <dt>First contentful paint</dt><dd>{milliseconds(metrics.firstContentfulPaintMs)}</dd>
          <dt>Largest contentful paint, latest observed</dt><dd>{milliseconds(metrics.largestContentfulPaintMs)}</dd>
          <dt>Layout shift score, observed</dt><dd>{metrics.cumulativeLayoutShift ?? 'Unavailable'}</dd>
        </dl>
      )}
    </section>
  );
}
