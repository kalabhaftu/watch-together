import type { DesktopDiscoveryPrivacy } from './useDesktopDiscoveryPrivacy';

export function DesktopDiscoveryPrivacySettings({ privacy }: { privacy: DesktopDiscoveryPrivacy }) {
  return (
    <section className="account-privacy-settings" aria-labelledby="desktop-discovery-privacy-title">
      <h3 id="desktop-discovery-privacy-title">Account discovery</h3>
      <div className="presence-setting-row">
        <input
          className="presence-setting-checkbox"
          id="desktop-findable-by-username"
          type="checkbox"
          checked={privacy.findableByUsername ?? false}
          disabled={privacy.loading || privacy.saving || privacy.findableByUsername === null}
          onChange={(event) => void privacy.update(event.currentTarget.checked)}
        />
        <div className="presence-setting-copy">
          <label htmlFor="desktop-findable-by-username">Allow exact username searches</label>
          <p>When off, people cannot find your account through friend search. Existing connections remain.</p>
        </div>
      </div>
      {privacy.loading && <p className="presence-setting-status" role="status">Loading account settings…</p>}
      {privacy.saving && <p className="presence-setting-status" role="status">Saving account settings…</p>}
      {privacy.error && (
        <div className="presence-setting-error" role="alert">
          <span>{privacy.error}</span>
          <button className="text-button" type="button" disabled={privacy.loading || privacy.saving} onClick={privacy.reload}>
            Try again
          </button>
        </div>
      )}
    </section>
  );
}
