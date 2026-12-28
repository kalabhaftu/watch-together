import { dataSaverModes, youtubeControlsModes, type DataSaverMode, type YouTubeControlsMode } from '../../../packages/contracts/account-settings';
import type { DesktopPlaybackSettingsState } from './useDesktopPlaybackSettings';

type DesktopPlaybackSettingsProps = {
  settings: DesktopPlaybackSettingsState;
};

const modeLabels: Record<DataSaverMode, string> = {
  auto: 'Automatic',
  high: 'High quality · highest rendition',
  balanced: 'Balanced · target 720p',
  'data-saver': 'Data Saver · target 480p',
  extreme: 'Extreme Data Saver · target 144p',
  'audio-only': 'Audio only when available',
};

export function DesktopPlaybackSettings({ settings }: DesktopPlaybackSettingsProps) {
  return (
    <section className="desktop-playback-settings" aria-labelledby="desktop-playback-settings-title">
      <div>
        <h3 id="desktop-playback-settings-title">Playback data use</h3>
      </div>
      <label className="field-label" htmlFor="desktop-data-saver-mode">Default playback data use</label>
      <select
        id="desktop-data-saver-mode"
        value={settings.dataSaverMode}
        disabled={settings.loading || settings.saving || Boolean(settings.error)}
        onChange={(event) => void settings.updateMode(event.currentTarget.value as DataSaverMode)}
      >
        {dataSaverModes.map((mode) => <option key={mode} value={mode}>{modeLabels[mode]}</option>)}
      </select>
      <p className="field-hint">This account preference is used for supported HLS playback. Audio only uses a separate audio stream when available and otherwise targets low video quality. You can override it in the player.</p>
      <label className="field-label" htmlFor="desktop-youtube-controls-mode">YouTube controls</label>
      <select id="desktop-youtube-controls-mode" value={settings.youtubeControlsMode}
        disabled={settings.loading || settings.saving || Boolean(settings.error)}
        onChange={(event) => void settings.updateYouTubeMode(event.currentTarget.value as YouTubeControlsMode)}>
        {youtubeControlsModes.map((mode) => <option key={mode} value={mode}>{
          mode === 'watch' ? 'Watch controls' : mode === 'native' ? 'Watch and YouTube controls' : 'YouTube controls'
        }</option>)}
      </select>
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
