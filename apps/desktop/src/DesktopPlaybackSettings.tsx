import { dataSaverModes, type DataSaverMode } from '../../../packages/contracts/account-settings';
import { useDesktopPlaybackSettings } from './useDesktopPlaybackSettings';

type DesktopPlaybackSettingsProps = {
  apiOrigin: string;
  userId: string;
};

const modeLabels: Record<DataSaverMode, string> = {
  auto: 'Automatic',
  high: 'High quality · highest rendition',
  balanced: 'Balanced · target 720p',
  'data-saver': 'Data Saver · target 480p',
  extreme: 'Extreme Data Saver · target 240p',
};

export function DesktopPlaybackSettings({ apiOrigin, userId }: DesktopPlaybackSettingsProps) {
  const settings = useDesktopPlaybackSettings({ apiOrigin, userId });

  return (
    <section className="desktop-playback-settings" aria-labelledby="desktop-playback-settings-title">
      <div>
        <p className="eyebrow">Playback</p>
        <h3 id="desktop-playback-settings-title">Playback data use</h3>
      </div>
      <label className="field-label" htmlFor="desktop-data-saver-mode">Default video quality</label>
      <select
        id="desktop-data-saver-mode"
        value={settings.dataSaverMode}
        disabled={settings.loading || settings.saving || Boolean(settings.error)}
        onChange={(event) => void settings.updateMode(event.currentTarget.value as DataSaverMode)}
      >
        {dataSaverModes.map((mode) => <option key={mode} value={mode}>{modeLabels[mode]}</option>)}
      </select>
      <p className="field-hint">This preference is shared with your account and used as the web HLS default. Desktop quality selection is not implemented yet.</p>
      {settings.loading ? <p className="presence-setting-status" role="status">Loading playback preference…</p> : null}
      {settings.saving ? <p className="presence-setting-status" role="status">Saving playback preference…</p> : null}
      {settings.notice ? <p className="presence-setting-status" role="status">{settings.notice}</p> : null}
      {settings.error ? (
        <div className="presence-setting-error" role="alert">
          <span>{settings.error}</span>
          <button className="text-button" type="button" disabled={settings.loading || settings.saving} onClick={settings.reload}>
            Try again
          </button>
        </div>
      ) : null}
    </section>
  );
}
