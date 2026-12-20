'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  mediaLibraryPlaybackAssetIdFromHistoryUrl,
  mediaLibraryPlaybackPath,
  mediaLibraryPlaybackResumePath,
} from '../media-library/media-library-playback-route';
import { formatWatchHistoryDate, formatWatchHistoryProgress, formatWatchHistoryTime } from './watch-history-format';
import { useHomeRecentHistory } from './use-home-recent-history';

export function HomeRecentHistory() {
  const { state, items } = useHomeRecentHistory();
  const [appOrigin, setAppOrigin] = useState('');

  useEffect(() => {
    setAppOrigin(window.location.origin);
  }, []);

  if (state !== 'ready' || items.length === 0 || !appOrigin) return null;

  return (
    <section className="home-recent-history" aria-labelledby="home-recent-history-title">
      <header className="home-recent-history-header">
        <div>
          <h2 id="home-recent-history-title">Pick up where you left off</h2>
        </div>
        <Link className="home-recent-history-all" href="/watch-history">
          View full history
        </Link>
      </header>
      <ul className="home-recent-history-list">
        {items.map((item) => {
          const assetId = mediaLibraryPlaybackAssetIdFromHistoryUrl(item.sourceUrl, appOrigin);
          const isComplete = item.durationMs > 0 && item.positionMs >= item.durationMs;
          const resumePositionMs = assetId && item.positionMs > 0 && !isComplete ? item.positionMs : null;
          const actionLabel = assetId
            ? resumePositionMs !== null
              ? `Resume at ${formatWatchHistoryTime(resumePositionMs)}`
              : isComplete
                ? 'Play again'
                : 'Play video'
            : 'Open source';
          const progressPercent =
            item.durationMs > 0 ? Math.min(100, Math.floor((item.positionMs / item.durationMs) * 100)) : null;

          return (
            <li className="home-recent-history-card" key={item.id}>
              <div className="home-recent-history-copy">
                <span className="home-recent-history-source">{assetId ? 'Private library' : 'Saved source'}</span>
                <h3 title={item.title}>{item.title}</h3>
                <p>
                  {formatWatchHistoryProgress(item)} · Watched {formatWatchHistoryDate(item.lastWatchedAt)}
                </p>
              </div>
              {progressPercent !== null ? (
                <div
                  className="home-recent-history-progress"
                  role="progressbar"
                  aria-label={`Playback progress for ${item.title}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progressPercent}
                >
                  <span style={{ width: `${progressPercent}%` }} />
                </div>
              ) : null}
              {assetId ? (
                <Link
                  className="button-secondary home-recent-history-action"
                  href={
                    resumePositionMs !== null
                      ? mediaLibraryPlaybackResumePath(assetId, resumePositionMs)
                      : mediaLibraryPlaybackPath(assetId)
                  }
                  aria-label={`${actionLabel} ${item.title} from your private media library`}
                >
                  {actionLabel}
                </Link>
              ) : (
                <a
                  className="button-secondary home-recent-history-action"
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${item.title} source in a new tab`}
                >
                  {actionLabel}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
