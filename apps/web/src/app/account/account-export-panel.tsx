'use client';

import { useAccountExport } from './use-account-export';

type AccountExportPanelProps = {
  onSessionExpired(): void;
};

export function AccountExportPanel({ onSessionExpired }: AccountExportPanelProps) {
  const exportState = useAccountExport(onSessionExpired);

  return (
    <section
      className="account-export-panel"
      aria-labelledby="account-export-title"
      aria-busy={exportState.downloading}
    >
      <header className="account-export-heading">
        <div>
          <h2 id="account-export-title">Download account data</h2>
        </div>
      </header>
      <p className="account-export-description">
        Download a JSON copy of your profile and settings, sign-in timestamps, social connections, messages and
        reactions you sent, room activity and invitations, personal watchlist, uploaded media metadata, watch history,
        and notifications.
      </p>
      <p className="account-export-privacy-note">
        The file includes private message text, media-library file details, and media source URLs. Links may contain
        sensitive information, so keep the downloaded file private.
      </p>
      {exportState.error ? (
        <p className="form-message form-message-error" role="alert">
          {exportState.error}
        </p>
      ) : null}
      <button
        className="button-secondary"
        type="button"
        onClick={() => void exportState.download()}
        disabled={exportState.downloading}
      >
        {exportState.downloading ? 'Preparing complete export…' : 'Download JSON export'}
      </button>
    </section>
  );
}
