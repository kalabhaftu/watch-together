'use client';

import type { HlsQualityLevel, HlsQualityMode, HlsQualitySupport } from './use-hls-media-source';

type PlaybackQualityControlProps = {
  roomId: string;
  isHlsMediaSource: boolean;
  enabled: boolean;
  qualityLevels: HlsQualityLevel[];
  qualityMode: HlsQualityMode;
  qualitySupport: HlsQualitySupport;
  onQualityModeChange(mode: HlsQualityMode): void;
};

export function PlaybackQualityControl({
  roomId,
  isHlsMediaSource,
  enabled,
  qualityLevels,
  qualityMode,
  qualitySupport,
  onQualityModeChange,
}: PlaybackQualityControlProps) {
  if (!isHlsMediaSource || !enabled || qualitySupport === 'idle' || qualitySupport === 'unavailable') return null;

  if (qualitySupport === 'native') {
    return <p className="playback-quality-note" role="status">Quality selection is managed by your browser for this source.</p>;
  }

  if (qualitySupport === 'hls' && qualityLevels.length === 0) {
    return <p className="playback-quality-note" role="status">This playlist does not expose selectable quality levels.</p>;
  }

  if (qualitySupport === 'hls' && qualityLevels.length === 1) {
    return <p className="playback-quality-note" role="status">This source provides one quality level; adaptive selection remains automatic.</p>;
  }

  return (
    <div className="playback-quality-control">
      <label htmlFor={`quality-${roomId}`}>Quality</label>
      <select
        id={`quality-${roomId}`}
        value={qualityMode}
        disabled={qualitySupport !== 'hls'}
        onChange={(event) => onQualityModeChange(event.currentTarget.value as HlsQualityMode)}
      >
        <option value="auto">Auto</option>
        <option value="data-saver">Data Saver · target 480p</option>
        <option value="extreme">Extreme Data Saver · target 240p</option>
        {qualityLevels.map((level) => <option key={level.id} value={`level:${level.id}`}>{level.label}</option>)}
      </select>
      <span className="field-hint">If no rendition meets the target, the lowest available rendition is used; targets are not guaranteed bandwidth caps.</span>
    </div>
  );
}
