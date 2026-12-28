'use client';

import { useEffect, useState, type RefObject } from 'react';
import { readVideoDiagnostics, type VideoDiagnostics } from './video-diagnostics';

export function VideoDiagnosticsPanel({ videoRef, sourceKey }: {
  videoRef: RefObject<HTMLVideoElement | null>;
  sourceKey: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [diagnostics, setDiagnostics] = useState<VideoDiagnostics | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const video = videoRef.current;
    if (!video) return;
    const update = () => setDiagnostics(readVideoDiagnostics(video));
    update();
    const timer = window.setInterval(update, 2_000);
    for (const event of ['loadedmetadata', 'durationchange', 'resize', 'progress', 'seeked', 'ratechange']) {
      video.addEventListener(event, update);
    }
    return () => {
      window.clearInterval(timer);
      for (const event of ['loadedmetadata', 'durationchange', 'resize', 'progress', 'seeked', 'ratechange']) {
        video.removeEventListener(event, update);
      }
    };
  }, [expanded, sourceKey, videoRef]);

  return (
    <details className="media-source-options" onToggle={(event) => {
      setExpanded(event.currentTarget.open);
      if (!event.currentTarget.open) setDiagnostics(null);
    }}>
      <summary>Video information</summary>
      {diagnostics ? (
        <dl className="video-diagnostics">
          <dt>Decoded dimensions</dt>
          <dd>{diagnostics.dimensions ? `${diagnostics.dimensions.width} × ${diagnostics.dimensions.height}` : 'Unavailable'}</dd>
          <dt>Duration</dt><dd>{diagnostics.duration === null ? 'Live or unknown' : `${Math.round(diagnostics.duration)} s`}</dd>
          <dt>Buffered ahead</dt><dd>{diagnostics.bufferedAhead === null ? 'Unavailable' : `${diagnostics.bufferedAhead.toFixed(1)} s`}</dd>
          <dt>Playback speed</dt><dd>{diagnostics.playbackRate}×</dd>
          <dt>Dropped frames</dt><dd>{diagnostics.frames ? `${diagnostics.frames.dropped} of ${diagnostics.frames.total}` : 'Unavailable'}</dd>
        </dl>
      ) : <p className="fine-print">Video information is unavailable until the local player is ready.</p>}
    </details>
  );
}
