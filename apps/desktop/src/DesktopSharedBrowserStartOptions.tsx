import {
  isSharedBrowserScreenPreset, MIN_SHARED_BROWSER_DURATION_SECONDS, type SharedBrowserScreenPreset,
} from '../../../packages/contracts/shared-browser';
import type { useDesktopSharedBrowserStartOptions } from './useDesktopSharedBrowserStartOptions';

const SCREEN_LABELS: Record<SharedBrowserScreenPreset, string> = {
  '960x540@15': 'Low bandwidth · 540p, 15 fps',
  '1280x720@30': 'HD · 720p, 30 fps',
  '1920x1080@30': 'Full HD · 1080p, 30 fps',
};

function durationLabel(seconds: number): string {
  if (seconds % 3600 === 0) return `${seconds / 3600} ${seconds === 3600 ? 'hour' : 'hours'}`;
  if (seconds % 60 === 0) return `${seconds / 60} ${seconds === 60 ? 'minute' : 'minutes'}`;
  return `${seconds} seconds`;
}

export function DesktopSharedBrowserStartOptions({ value, disabled }: {
  value: ReturnType<typeof useDesktopSharedBrowserStartOptions>; disabled: boolean;
}) {
  const duration = value.options?.duration?.minimumDurationSeconds !== null ? value.options?.duration : null;
  const profiles = value.options?.profiles.filter(({ id }) => id !== 'default') ?? [];
  const screens = value.options?.screens ?? [];
  const durations = duration ? [...new Set([
    MIN_SHARED_BROWSER_DURATION_SECONDS, 300, 900, 1800, 3600, 10800, 21600, 43200, 86400,
    duration.maximumDurationSeconds,
  ])].filter((seconds) => seconds >= MIN_SHARED_BROWSER_DURATION_SECONDS &&
    seconds <= duration.maximumDurationSeconds && seconds !== duration.defaultDurationSeconds)
    .sort((a, b) => a - b) : [];
  return <>
    {screens.length > 0 && <label className="field-label">Display quality
      <select value={value.value.screen ?? 'default'} disabled={disabled} onChange={(event) => {
        const screen = event.currentTarget.value;
        if (screen === 'default') value.select({ screen: undefined });
        else if (isSharedBrowserScreenPreset(screen) && screens.includes(screen)) value.select({ screen });
      }}>
        <option value="default">Server default</option>
        {screens.map((screen) => <option key={screen} value={screen}>{SCREEN_LABELS[screen]}</option>)}
      </select>
    </label>}
    {duration && <label className="field-label">Session length
      <select value={value.value.durationSeconds ?? 'default'} disabled={disabled} onChange={(event) => {
        const seconds = Number(event.currentTarget.value);
        value.select({ durationSeconds: Number.isSafeInteger(seconds) && durations.includes(seconds) ? seconds : undefined });
      }}>
        <option value="default">Server default ({durationLabel(duration.defaultDurationSeconds)})</option>
        {durations.map((seconds) => <option key={seconds} value={seconds}>{durationLabel(seconds)}</option>)}
      </select>
    </label>}
    {profiles.length > 0 && <label className="field-label">Browser location and size
      <select value={value.value.cloudProfileId ?? 'default'} disabled={disabled} onChange={(event) => {
        const id = event.currentTarget.value;
        value.select({ cloudProfileId: profiles.some((profile) => profile.id === id) ? id : undefined });
      }}>
        <option value="default">Server default</option>
        {profiles.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>}
    {value.options?.unavailable && <p role="status">Some browser options are unavailable. Server defaults can still be used.</p>}
  </>;
}
