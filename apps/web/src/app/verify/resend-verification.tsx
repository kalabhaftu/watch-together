import { useState, type FormEvent } from 'react';
import { AuthRequestError, authRequest } from '../auth-client';
export function ResendVerification() {
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [failed, setFailed] = useState(false);
  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResending(true);
    setFailed(false);
    setResendMessage('');
    const form = new FormData(event.currentTarget);
    const email = String(form.get('resendEmail') ?? '').trim();
    try {
      await authRequest('resend-verification', 'POST', { email });
      setResendMessage('If this account needs verification, check your email for a new link.');
    } catch (error) {
      setFailed(true);
      setResendMessage(error instanceof AuthRequestError ? error.message : 'Could not send the verification link. Try again.');
    } finally {
      setResending(false);
    }
  }

  return (
    <form className="resend-form" onSubmit={resend}>
      <label htmlFor="resendEmail">Email address</label>
      <input id="resendEmail" name="resendEmail" type="email" autoComplete="email" maxLength={320} required />
      {resendMessage ? (
        <p className={failed ? 'form-message form-message-error' : 'form-message'} role={failed ? 'alert' : 'status'}>
          {resendMessage}
        </p>
      ) : null}
      <button className="button-secondary" type="submit" disabled={resending}>
        {resending ? 'Sending…' : 'Send verification link'}
      </button>
    </form>
  );
}
