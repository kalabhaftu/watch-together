type DesktopPresencePrivacySettingsProps = {
  showPresenceToFriends: boolean | null;
  loading: boolean;
  saving: boolean;
  error: string;
  onVisibilityChange(value: boolean): void;
  onReload(): void;
};

export function DesktopPresencePrivacySettings({
  showPresenceToFriends,
  loading,
  saving,
  error,
  onVisibilityChange,
  onReload,
}: DesktopPresencePrivacySettingsProps) {
  return (
    <section className="account-privacy-settings" aria-labelledby="presence-visibility-title">
      <div>
        <p className="eyebrow">Privacy</p>
        <h3 id="presence-visibility-title">Presence visibility</h3>
      </div>
      <div className="presence-setting-row">
        <input
          className="presence-setting-checkbox"
          id="desktop-show-presence"
          type="checkbox"
          checked={showPresenceToFriends ?? false}
          disabled={loading || saving || showPresenceToFriends === null}
          onChange={(event) => onVisibilityChange(event.currentTarget.checked)}
        />
        <div className="presence-setting-copy">
          <label htmlFor="desktop-show-presence">Show when I’m online</label>
          <p>When off, friends and room members won’t see whether you’re online, when you were last seen, or your custom status. Your room access and membership stay the same.</p>
        </div>
      </div>
      {loading ? <p className="presence-setting-status" role="status">Loading account settings…</p> : null}
      {saving ? <p className="presence-setting-status" role="status">Saving account settings…</p> : null}
      {error ? (
        <div className="presence-setting-error" role="alert">
          <span>{error}</span>
          <button className="text-button" type="button" disabled={loading || saving} onClick={onReload}>
            Try again
          </button>
        </div>
      ) : null}
    </section>
  );
}
