import type { DataSaverMode } from '../../../packages/contracts/account-settings';
import type {
  AdaptiveNetworkQualityCap,
  HlsQualityLevel,
  HlsQualitySelection,
} from '../../../packages/contracts/hls-playback';
import type { DesktopHlsQualitySupport } from './useDesktopHlsMediaSource';

type DesktopHlsQualityControlProps = {
  isHlsMediaSource: boolean;
  qualityLevels: HlsQualityLevel[];
  currentLevelBitrateBps: number | null;
  qualityMode: HlsQualitySelection;
  qualitySupport: DesktopHlsQualitySupport;
  networkQualityCap: AdaptiveNetworkQualityCap | null;
  networkCapApplied: boolean;
  accountQualityMode: DataSaverMode;
  accountQualityReady: boolean;
  accountQualityError: string;
  onRetryAccountQuality(): void;
  onQualityModeChange(mode: HlsQualitySelection): void;
};

const accountModeLabel: Record<DataSaverMode, string> = {
  auto: 'Automatic',
  high: 'High quality',
  balanced: 'Balanced',
  'data-saver': 'Data Saver',
  extreme: 'Extreme Data Saver',
  'audio-only': 'Audio only when available',
};

const networkCapReasonLabel: Record<AdaptiveNetworkQualityCap['reason'], string> = {
  'slow-network': 'slow connection estimate',
  'limited-network': 'limited connection estimate',
  'browser-data-saver': 'WebView Data Saver preference',
};

export function DesktopHlsQualityControl({
  isHlsMediaSource,
  qualityLevels,
  currentLevelBitrateBps,
  qualityMode,
  qualitySupport,
  networkQualityCap,
  networkCapApplied,
  accountQualityMode,
  accountQualityReady,
  accountQualityError,
  onRetryAccountQuality,
  onQualityModeChange,
}: DesktopHlsQualityControlProps) {
  if (!isHlsMediaSource || qualitySupport === 'idle') return null;

  if (qualitySupport === 'loading') {
    return <p className="field-hint" role="status">Loading HLS quality options…</p>;
  }

  if (qualitySupport === 'unavailable') {
    return <p className="field-hint" role="status">HLS quality selection is unavailable for this source on this device.</p>;
  }

  if (qualitySupport === 'native') {
    return <p className="field-hint" role="status">Quality selection for this HLS source is managed by the WebView.</p>;
  }

  if (qualityLevels.length === 0) {
    return (
      <>
        <p className="field-hint" role="status">This playlist does not expose selectable quality levels.</p>
        <HlsDataUseEstimate bitrateBps={currentLevelBitrateBps} />
      </>
    );
  }

  if (qualityLevels.length === 1) {
    return (
      <>
        <p className="field-hint" role="status">This source provides one quality level, so there is no local quality choice.</p>
        <HlsDataUseEstimate bitrateBps={currentLevelBitrateBps} />
      </>
    );
  }

  return (
    <div className="desktop-playback-rate desktop-hls-quality-control">
      <label className="field-label" htmlFor="desktop-hls-quality">Quality on this device</label>
      <select
        id="desktop-hls-quality"
        value={qualityMode}
        onChange={(event) => onQualityModeChange(event.currentTarget.value as HlsQualitySelection)}
      >
        <option value="account" disabled={!accountQualityReady}>
          {accountQualityReady
            ? `Account default · ${accountModeLabel[accountQualityMode]}`
            : 'Account default · Loading…'}
        </option>
        <option value="auto">Automatic</option>
        <option value="high">High quality · highest rendition</option>
        <option value="balanced">Balanced · target 720p</option>
        <option value="data-saver">Data Saver · target 480p</option>
        <option value="extreme">Extreme Data Saver · target 144p</option>
        {qualityLevels.map((level) => (
          <option key={level.id} value={`level:${level.id}`}>{level.label}</option>
        ))}
      </select>
      <p className="field-hint">
        Quality is selected on this device. Targets are not bandwidth guarantees; if none is available, the lowest playlist rendition is used.
      </p>
      <HlsDataUseEstimate bitrateBps={currentLevelBitrateBps} />
      {networkCapApplied && networkQualityCap ? (
        <p className="field-hint" role="status" aria-live="polite">
          The {networkCapReasonLabel[networkQualityCap.reason]} limits this adaptive mode to up to {networkQualityCap.maxHeight}p when the playlist offers a matching rendition. High quality or a fixed rendition overrides this estimate.
        </p>
      ) : null}
      {accountQualityError ? (
        <div className="desktop-hls-preference-error" role="alert">
          <span>Account quality preference could not be loaded; Automatic is used as the default.</span>
          <button className="text-button" type="button" onClick={onRetryAccountQuality}>Retry</button>
        </div>
      ) : null}
    </div>
  );
}

function HlsDataUseEstimate({ bitrateBps }: { bitrateBps: number | null }) {
  if (bitrateBps === null || !Number.isFinite(bitrateBps) || bitrateBps <= 0) return null;
  const megabytesPerMinute = bitrateBps * 60 / 8 / 1_000_000;
  return (
    <p className="field-hint">
      Approx. HLS data use: {megabytesPerMinute.toFixed(1)} MB/min based on the active rendition; actual use varies.
    </p>
  );
}
