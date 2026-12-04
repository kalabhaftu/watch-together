import { useDesktopAccountExport } from './useDesktopAccountExport';
import './styles/account-export.css';

type DesktopAccountExportProps = {
  onExportStarted(): void;
  onSessionExpired(): void;
};

export function DesktopAccountExport({ onExportStarted, onSessionExpired }: DesktopAccountExportProps) {
  const state = useDesktopAccountExport({ onExportStarted, onSessionExpired });

  return (
    <section className="desktop-account-export" aria-labelledby="desktop-account-export-title" aria-busy={state.downloading}>
      <header className="desktop-account-export-heading">
        <div>
          <p className="eyebrow">Your data</p>
          <h3 id="desktop-account-export-title">Download account data</h3>
        </div>
      </header>
      <p className="desktop-account-export-description">
        Save a versioned JSON copy of your profile and settings, sign-in timestamps, social records, private messages,
        room activity and invitations, personal watchlist, uploaded media metadata, watch history, and notifications.
      </p>
      <p className="desktop-account-export-privacy">
        The file can include private message text and media source URLs, including sensitive values in URL queries. Keep it private.
      </p>
      {state.error ? <p className="desktop-account-export-error" role="alert">{state.error}</p> : null}
      <button
        className="secondary-button desktop-account-export-button"
        type="button"
        onClick={() => void state.download()}
        disabled={state.downloading}
      >
        {state.downloading ? 'Preparing complete export…' : 'Download JSON export'}
      </button>
    </section>
  );
}
