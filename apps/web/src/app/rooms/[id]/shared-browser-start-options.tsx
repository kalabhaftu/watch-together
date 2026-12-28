import { ThemeSelect } from '../../ui/theme-select';
import { MIN_SHARED_BROWSER_DURATION_SECONDS } from '../../../../../../packages/contracts/shared-browser';
import type { useSharedBrowserStartOptions } from './use-shared-browser-start-options';
import styles from './shared-browser-panel.module.css';

type StartOptions = ReturnType<typeof useSharedBrowserStartOptions>;

function durationLabel(seconds: number): string {
  if (seconds % 3600 === 0) return `${seconds / 3600} ${seconds === 3600 ? 'hour' : 'hours'}`;
  if (seconds % 60 === 0) return `${seconds / 60} ${seconds === 60 ? 'minute' : 'minutes'}`;
  return `${seconds} seconds`;
}

export function SharedBrowserStartOptions({ value, disabled }: { value: StartOptions; disabled: boolean }) {
  const duration = value.options?.duration;
  const profiles = value.options?.profiles.filter(({ id }) => id !== 'default') ?? [];
  const durations = duration ? [...new Set([
    MIN_SHARED_BROWSER_DURATION_SECONDS, 300, 900, 1800, 3600, 10800, 21600, 43200, 86400,
    duration.maximumDurationSeconds,
  ])].filter((seconds) => seconds <= duration.maximumDurationSeconds && seconds !== duration.defaultDurationSeconds)
    .sort((a, b) => a - b) : [];

  return <>
    {duration && <div className={styles.controllerPicker}>
      <label htmlFor="shared-browser-duration">Session length</label>
      <ThemeSelect id="shared-browser-duration" value={value.durationSeconds ?? 'default'} disabled={disabled}
        onChange={(event) => value.setDuration(event.currentTarget.value === 'default' ? undefined : Number(event.currentTarget.value))}>
        <option value="default">Server default ({durationLabel(duration.defaultDurationSeconds)})</option>
        {durations.map((seconds) => <option key={seconds} value={seconds}>{durationLabel(seconds)}</option>)}
      </ThemeSelect>
    </div>}
    {profiles.length > 0 && <div className={styles.controllerPicker}>
      <label htmlFor="shared-browser-cloud-profile">Browser location and size</label>
      <ThemeSelect id="shared-browser-cloud-profile" value={value.cloudProfileId ?? 'default'} disabled={disabled}
        onChange={(event) => value.setCloudProfile(event.currentTarget.value === 'default' ? undefined : event.currentTarget.value)}>
        <option value="default">Server default</option>
        {profiles.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </ThemeSelect>
    </div>}
    {value.options?.profilesUnavailable && <p role="status">Additional browser locations are unavailable. The server default can still be used.</p>}
  </>;
}
