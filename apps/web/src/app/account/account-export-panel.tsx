'use client';

import { useAccountExport } from './use-account-export';

type AccountExportPanelProps = {
  onSessionExpired(): void;
};

export function AccountExportPanel({ onSessionExpired }: AccountExportPanelProps) {
  const exportState = useAccountExport(onSessionExpired);

  return (
    <section className="account-export-panel" aria-labelledby="account-export-title" aria-busy={exportState.downloading}>
      <header className="account-export-heading">
        <div>
          <p className="eyebrow">Your data</p>
          <h2 id="account-export-title">Download account data</h2>
        </div>
      </header>
      <p className="account-export-description">
        Download a JSON copy of your profile and settings, sign-in timestamps, social records, authored messages and reactions,
        room activity and invitations, personal watchlist, uploaded media metadata, watch history, and notifications.
      </p>
      <p className="account-export-privacy-note">
        The file includes private message text, media-library file details, and media source URLs. A URL may contain sensitive values in its query string;
        keep the downloaded file private.
      </p>
      {exportState.error ? <p className="form-message form-message-error" role="alert">{exportState.error}</p> : null}
      <button className="button-secondary" type="button" onClick={() => void exportState.download()} disabled={exportState.downloading}>
        {exportState.downloading ? 'Preparing complete export…' : 'Download JSON export'}
      </button>
    </section>
  );
}
