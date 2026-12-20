'use client';

import { useEffect, useRef, useState } from 'react';

import { PasswordResetForm } from './password-reset-form';
import { PasswordResetRequestForm } from './password-reset-request-form';

type ResetFlowState =
  | { kind: 'loading' }
  | { kind: 'request' }
  | { kind: 'reset'; token: string }
  | { kind: 'invalid' };

export function PasswordResetFlow() {
  const [state, setState] = useState<ResetFlowState>({ kind: 'loading' });

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    window.history.replaceState(null, '', '/reset-password');
    if (!token) {
      setState({ kind: 'request' });
    } else if (/^[A-Za-z0-9_-]{43}$/.test(token)) {
      setState({ kind: 'reset', token });
    } else {
      setState({ kind: 'invalid' });
    }
  }, []);

  if (state.kind === 'loading')
    return (
      <p className="auth-status" role="status">
        Loading password recovery…
      </p>
    );
  if (state.kind === 'request') return <PasswordResetRequestForm />;
  if (state.kind === 'reset') return <PasswordResetForm token={state.token} />;

  return (
    <div className="auth-result" role="alert">
      <h2>Reset link is invalid</h2>

      <button className="button-primary" type="button" onClick={() => setState({ kind: 'request' })}>
        Request a new link
      </button>
    </div>
  );
}
