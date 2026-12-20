import { useState, type FormEventHandler } from 'react';
import type { ApiStatus, AuthMode, DesktopAction } from './desktop-contracts';
import { DesktopPasswordResetRequest } from './DesktopPasswordResetRequest';

type DesktopAuthScreenProps = {
  apiOriginDraft: string;
  apiStatus: ApiStatus;
  apiMessage: string;
  onApiOriginDraftChange: (value: string) => void;
  onApplyApiOrigin: FormEventHandler<HTMLFormElement>;
  onBrandClick: () => void;
  onRetryApi: () => void;
  sessionError: string;
  error: string;
  notice: string;
  authMode: AuthMode;
  onToggleAuthMode: () => void;
  authEmail: string;
  onAuthEmailChange: (value: string) => void;
  authPassword: string;
  onAuthPasswordChange: (value: string) => void;
  authUsername: string;
  onAuthUsernameChange: (value: string) => void;
  authDisplayName: string;
  onAuthDisplayNameChange: (value: string) => void;
  action: DesktopAction;
  onSubmitAuth: FormEventHandler<HTMLFormElement>;
  authMessage: string;
  verificationUrl: string;
  onCopyVerification: () => void;
};

export function DesktopAuthScreen({
  apiOriginDraft,
  apiStatus,
  apiMessage,
  onApiOriginDraftChange,
  onApplyApiOrigin,
  onBrandClick,
  onRetryApi,
  sessionError,
  error,
  notice,
  authMode,
  onToggleAuthMode,
  authEmail,
  onAuthEmailChange,
  authPassword,
  onAuthPasswordChange,
  authUsername,
  onAuthUsernameChange,
  authDisplayName,
  onAuthDisplayNameChange,
  action,
  onSubmitAuth,
  authMessage,
  verificationUrl,
  onCopyVerification,
}: DesktopAuthScreenProps) {
  const [requestingPasswordReset, setRequestingPasswordReset] = useState(false);
  const showingPasswordReset = authMode === 'login' && requestingPasswordReset;

  return (
    <main className="auth-screen">
      <section className="auth-aside" aria-label="About Watch">
        <button className="brand auth-brand" type="button" onClick={() => { setRequestingPasswordReset(false); onBrandClick(); }}>
          <img className="brand-mark" src="/mark.svg" alt="" width="30" height="30" />
          <span>Watch</span>
        </button>
        <div className="auth-intro">
          <p className="eyebrow">Watch for Windows</p>
          <h1>Good stories are better together.</h1>
          <p>Sign in to find your private rooms, invite your people, and make movie night feel closer.</p>
        </div>
        <p className="auth-footnote">Independent desktop app · shared Watch account</p>
      </section>

      <section className="auth-main" aria-labelledby="auth-title">
        <div className="auth-panel">
          <p className="eyebrow">Your Watch account</p>
          <h2 id="auth-title">{showingPasswordReset ? 'Reset your password' : authMode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
          {!showingPasswordReset ? (
            <p className="auth-subtitle">
              {authMode === 'login'
                ? 'Use the account you share with Watch on the web.'
                : 'Your account works across Watch clients.'}
            </p>
          ) : null}
          <section className="api-setup" aria-labelledby="api-setup-title">
            <div className="api-setup-heading">
              <div><p className="eyebrow">Connection</p><h3 id="api-setup-title">Shared API</h3></div>
              <span className={`api-status api-status-${apiStatus}`}><span aria-hidden="true" />{apiStatus === 'ready' ? 'Ready' : apiStatus === 'checking' ? 'Checking' : apiStatus === 'unavailable' ? 'Unavailable' : 'Set up'}</span>
            </div>
            <form className="api-form" onSubmit={onApplyApiOrigin}>
              <label className="field-label" htmlFor="auth-api-origin">API origin</label>
              <div className="api-input-row">
                <input id="auth-api-origin" type="url" inputMode="url" placeholder={import.meta.env.DEV ? 'http://127.0.0.1:3001' : 'https://api.example.com'} required value={apiOriginDraft} onChange={(event) => onApiOriginDraftChange(event.target.value)} />
                <button className="secondary-button" type="submit" disabled={action === 'configure-api'}>{action === 'configure-api' ? 'Checking…' : 'Connect'}</button>
              </div>
              <p className="api-hint">{import.meta.env.DEV ? 'Local HTTP is allowed for development. Use an HTTPS origin for deployed APIs.' : 'Use your Watch API HTTPS origin.'}</p>
            </form>
            {apiMessage && <p className={`api-message${apiStatus === 'unavailable' ? ' api-message-error' : ''}`} role="status">{apiMessage}</p>}
          </section>
          {sessionError && (
            <div className="inline-alert" role="alert">
              <span>{sessionError}</span>
              <button className="text-button" type="button" onClick={onRetryApi}>Retry</button>
            </div>
          )}
          {!showingPasswordReset && error && <p className="alert alert-error" role="alert">{error}</p>}
          {!showingPasswordReset && authMessage && (
            <div className="alert alert-success" role="status">
              <p>{authMessage}</p>
              {verificationUrl && (
                <div className="verification-box">
                  <p>Development verification link</p>
                  <code>{verificationUrl}</code>
                  <button className="text-button" type="button" onClick={onCopyVerification}>Copy link</button>
                </div>
              )}
              <p className="alert-hint">Verify your email in the browser, then return to this desktop app and sign in. Browser and desktop sessions are separate.</p>
            </div>
          )}
          {showingPasswordReset ? (
            <DesktopPasswordResetRequest
              initialEmail={authEmail}
              onBackToSignIn={() => setRequestingPasswordReset(false)}
            />
          ) : (
            <>
              <form className="auth-form" onSubmit={onSubmitAuth}>
                {authMode === 'register' && (
                  <>
                    <label className="field-label" htmlFor="display-name">Display name</label>
                    <input id="display-name" autoComplete="name" maxLength={50} required value={authDisplayName} onChange={(event) => onAuthDisplayNameChange(event.target.value)} />
                    <label className="field-label" htmlFor="username">Username</label>
                    <input id="username" autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" required value={authUsername} onChange={(event) => onAuthUsernameChange(event.target.value)} />
                    <span className="field-hint">3–24 letters, numbers, or underscores.</span>
                  </>
                )}
                <label className="field-label" htmlFor="email">Email</label>
                <input id="email" type="email" autoComplete="email" maxLength={320} required value={authEmail} onChange={(event) => onAuthEmailChange(event.target.value)} />
                <label className="field-label" htmlFor="password">Password</label>
                <input id="password" type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} minLength={authMode === 'register' ? 12 : undefined} required value={authPassword} onChange={(event) => onAuthPasswordChange(event.target.value)} />
                {authMode === 'register' && <span className="field-hint">Use at least 12 characters.</span>}
                {authMode === 'login' ? <button className="text-button auth-reset-link" type="button" onClick={() => setRequestingPasswordReset(true)}>Forgot password?</button> : null}
                <button className="primary-button auth-submit" type="submit" disabled={action !== null}>
                  {action === 'login' ? 'Signing in…' : action === 'register' ? 'Creating account…' : authMode === 'login' ? 'Sign in' : 'Create account'}
                </button>
              </form>
              <p className="auth-switch">
                {authMode === 'login' ? 'New to Watch?' : 'Already have an account?'}{' '}
                <button className="text-button" type="button" onClick={() => { setRequestingPasswordReset(false); onToggleAuthMode(); }}>{authMode === 'login' ? 'Create an account' : 'Sign in instead'}</button>
              </p>
            </>
          )}
          <p className="sr-only" role="status">{notice}</p>
        </div>
        <p className="auth-legal">By continuing, your account is protected by the shared Watch API.</p>
      </section>
    </main>
  );
}
