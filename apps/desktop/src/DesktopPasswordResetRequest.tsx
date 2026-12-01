import { invoke } from '@tauri-apps/api/core';
import { useState, type FormEvent } from 'react';

const GENERIC_SUCCESS_MESSAGE = 'If an account matches that email, we will send a password reset link.';

type ResetRequestResponse = {
  message: string;
  resetUrl?: string;
};

type RequestState = 'idle' | 'submitting' | 'success' | 'error';

function parseResponse(value: unknown): ResetRequestResponse {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('The password reset service returned an unexpected response.');
  }
  const result = value as Record<string, unknown>;
  const keys = Object.keys(result);
  const hasResetUrl = Object.hasOwn(result, 'resetUrl');
  if (
    keys.length !== (hasResetUrl ? 2 : 1) ||
    result.message !== GENERIC_SUCCESS_MESSAGE ||
    keys.some((key) => key !== 'message' && key !== 'resetUrl')
  ) {
    throw new Error('The password reset service returned an unexpected response.');
  }
  if (hasResetUrl) {
    if (typeof result.resetUrl !== 'string' || !isSafeResetUrl(result.resetUrl)) {
      throw new Error('The development reset link is invalid.');
    }
    return { message: result.message, resetUrl: result.resetUrl };
  }
  return { message: result.message };
}

function isSafeResetUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'The password reset request could not be completed. Try again.';
}

export function DesktopPasswordResetRequest({
  initialEmail,
  onBackToSignIn,
}: {
  initialEmail: string;
  onBackToSignIn(): void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [state, setState] = useState<RequestState>('idle');
  const [error, setError] = useState('');
  const [resetUrl, setResetUrl] = useState('');
  const [copyMessage, setCopyMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === 'submitting') return;
    setState('submitting');
    setError('');
    setCopyMessage('');
    try {
      const result = parseResponse(await invoke<unknown>('desktop_request_password_reset', { email: email.trim() }));
      setResetUrl(result.resetUrl ?? '');
      setState('success');
    } catch (cause) {
      setState('error');
      setError(readableError(cause));
    }
  }

  async function copyDevelopmentLink() {
    if (!resetUrl) return;
    try {
      await navigator.clipboard.writeText(resetUrl);
      setCopyMessage('Development reset link copied.');
    } catch {
      setCopyMessage('Copy failed. Select and copy the development link above.');
    }
  }

  function requestAnotherLink() {
    setState('idle');
    setError('');
    setCopyMessage('');
  }

  return (
    <section className="password-reset-request" aria-labelledby="auth-title">
      {state === 'success' ? (
        <div className="password-reset-success" role="status" aria-live="polite">
          <p>{GENERIC_SUCCESS_MESSAGE}</p>
          {resetUrl ? (
            <div className="verification-box password-reset-development-link">
              <p>Development reset link</p>
              <code>{resetUrl}</code>
              <small>Copy this link and open it in your web browser to finish resetting your password.</small>
              <button className="text-button" type="button" onClick={() => void copyDevelopmentLink()}>Copy local link</button>
              {copyMessage ? <small role="status">{copyMessage}</small> : null}
            </div>
          ) : null}
          <div className="password-reset-actions">
            <button className="secondary-button" type="button" onClick={requestAnotherLink}>Request another link</button>
            <button className="text-button" type="button" onClick={onBackToSignIn}>Back to sign in</button>
          </div>
        </div>
      ) : (
        <>
          <p className="auth-subtitle">Enter your account email. We’ll show the same confirmation whether or not an account matches.</p>
          {state === 'error' ? <p className="alert alert-error" role="alert">{error}</p> : null}
          <form className="auth-form password-reset-form" onSubmit={(event) => void submit(event)}>
            <label className="field-label" htmlFor="password-reset-email">Email</label>
            <input id="password-reset-email" type="email" autoComplete="email" maxLength={320} required value={email} onChange={(event) => setEmail(event.currentTarget.value)} disabled={state === 'submitting'} />
            <button className="primary-button auth-submit" type="submit" disabled={state === 'submitting'}>
              {state === 'submitting' ? 'Sending…' : state === 'error' ? 'Try again' : 'Send reset link'}
            </button>
          </form>
          <button className="text-button password-reset-back" type="button" onClick={onBackToSignIn}>Back to sign in</button>
        </>
      )}
    </section>
  );
}
