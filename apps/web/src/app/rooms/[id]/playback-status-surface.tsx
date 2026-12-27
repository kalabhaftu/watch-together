import type { ReactNode } from 'react';

export function PlaybackStatusSurface({ title, children }: { title: string; children: ReactNode }) {
  return <section className="playback-panel" aria-labelledby="playback-title">
    <div className="playback-cinema-stage">
      <div className="player-surface">
        <div className="video-frame">
          <div className="playback-status-surface">
            <h3 id="playback-title">{title}</h3>
            {children}
          </div>
        </div>
      </div>
    </div>
  </section>;
}
