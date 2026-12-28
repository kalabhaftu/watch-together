'use client';
import { ThemeSelect } from '../ui/theme-select';


import type {
  HlsQualityLevel,
  AdaptiveNetworkQualityCap,
} from '../../../../../packages/contracts/hls-playback';
import type { HlsQualitySupport, WebHlsQualitySelection } from './use-hls-media-source';
import type { DataSaverMode } from '../../../../../packages/contracts/account-settings';

type HlsQualityControlProps = {
  id: string;
  isHlsMediaSource: boolean;
  enabled: boolean;
  qualityLevels: HlsQualityLevel[];
  currentLevelBitrateBps: number | null;
  qualityMode: WebHlsQualitySelection;
  audioOnlyAvailable: boolean;
  automaticAudioFallback: boolean;
  onAutomaticAudioFallbackChange(enabled: boolean): void;
  qualitySupport: HlsQualitySupport;
  accountQualityMode: DataSaverMode;
  networkQualityCap: AdaptiveNetworkQualityCap | null;
  networkCapApplied: boolean;
  onQualityModeChange(mode: WebHlsQualitySelection): void;
};

const accountModeLabel: Record<DataSaverMode, string> = {
  auto: 'Automatic',
  high: 'High quality',
  balanced: 'Balanced',
  'data-saver': 'Data Saver',
  extreme: 'Extreme Data Saver',
  'audio-only': 'Audio only',
};

const networkCapReasonLabel: Record<AdaptiveNetworkQualityCap['reason'], string> = {
  'slow-network': 'slow connection estimate',
  'limited-network': 'limited connection estimate',
  'browser-data-saver': 'browser Data Saver preference',
};

export function HlsQualityControl({
  id,
  isHlsMediaSource,
  enabled,
  qualityLevels,
  currentLevelBitrateBps,
  qualityMode,
  audioOnlyAvailable,
  automaticAudioFallback,
  onAutomaticAudioFallbackChange,
  qualitySupport,
  accountQualityMode,
  networkQualityCap,
  networkCapApplied,
  onQualityModeChange,
}: HlsQualityControlProps) {
  if (!isHlsMediaSource || !enabled || qualitySupport === 'idle' || qualitySupport === 'unavailable') return null;

  const dataUseEstimate = qualitySupport === 'hls' && currentLevelBitrateBps !== null
    ? `Approx. data use at the active level: about ${formatMegabytesPerMinute(currentLevelBitrateBps)} MB/min (${(currentLevelBitrateBps / 1_000_000).toFixed(1)} Mb/s advertised). Actual use varies with content and audio.`
    : null;

  if (qualitySupport === 'native') {
    return <p className="playback-quality-note" role="status">Quality selection is managed by your browser for this source.</p>;
  }

  if (qualitySupport === 'hls' && qualityLevels.length === 0 && !audioOnlyAvailable) {
    return (
      <>
        <p className="playback-quality-note" role="status">This playlist does not expose selectable quality levels.</p>
        {dataUseEstimate ? <p className="playback-quality-note">{dataUseEstimate}</p> : null}
      </>
    );
  }

  if (qualitySupport === 'hls' && qualityLevels.length === 1 && !audioOnlyAvailable) {
    return (
      <>
        <p className="playback-quality-note" role="status">This source provides one quality level; adaptive selection remains automatic.</p>
        {dataUseEstimate ? <p className="playback-quality-note">{dataUseEstimate}</p> : null}
      </>
    );
  }

  return (
    <div className="playback-quality-control">
      <label htmlFor={`quality-${id}`}>Quality</label>
      <ThemeSelect
        id={`quality-${id}`}
        value={qualityMode}
        disabled={qualitySupport !== 'hls'}
        onChange={(event) => onQualityModeChange(event.currentTarget.value as WebHlsQualitySelection)}
      >
        <option value="account">Account default · {accountModeLabel[accountQualityMode]}</option>
        <option value="auto">Automatic</option>
        <option value="high">High quality · highest rendition</option>
        <option value="balanced">Balanced · target 720p</option>
        <option value="data-saver">Data Saver · target 480p</option>
        <option value="extreme">Extreme Data Saver · target 144p</option>
        {audioOnlyAvailable && <option value="audio-only">Audio only</option>}
        {qualityLevels.map((level) => <option key={level.id} value={`level:${level.id}`}>{level.label}</option>)}
      </ThemeSelect>
      {audioOnlyAvailable && accountQualityMode !== 'audio-only' && (
        <label>
          <input type="checkbox" checked={automaticAudioFallback}
            onChange={(event) => onAutomaticAudioFallbackChange(event.currentTarget.checked)} />
          Switch to audio on a sustained slow connection
        </label>
      )}
      {automaticAudioFallback && <span className="field-hint">Video returns after the connection improves. Choosing a quality manually turns this off.</span>}
      <span className="field-hint">If no rendition meets the target, the lowest available rendition is used; targets are not guaranteed bandwidth caps.</span>
      {dataUseEstimate ? <span className="field-hint">{dataUseEstimate}</span> : null}
      {networkCapApplied && networkQualityCap ? (
        <span className="field-hint" role="status" aria-live="polite">
          The {networkCapReasonLabel[networkQualityCap.reason]} limits this adaptive mode to up to {networkQualityCap.maxHeight}p when the playlist offers a matching rendition. High quality or a fixed rendition overrides this estimate.
        </span>
      ) : null}
    </div>
  );
}

function formatMegabytesPerMinute(bitrateBps: number): string {
  const megabytesPerMinute = (bitrateBps / 8) * 60 / 1_000_000;
  return megabytesPerMinute < 0.1 ? megabytesPerMinute.toFixed(2) : megabytesPerMinute.toFixed(1);
}
