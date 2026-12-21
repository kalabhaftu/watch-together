'use client';

import { AnonymousIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState } from 'react';
import { AuthRequestError, authRequest } from '../auth-client';
import styles from './anonymous-entry.module.css';

export function AnonymousEntry({
  disabled = false,
  destination,
  onStarted,
  onPendingChange,
}: {
  disabled?: boolean;
  destination?: () => string;
  onStarted?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function start() {
    if (pending || disabled) return;
    setPending(true);
    onPendingChange?.(true);
    setError('');
    try {
      await authRequest('anonymous', 'POST');
      if (onStarted) onStarted();
      else window.location.replace(destination?.() ?? '/home');
    } catch (cause) {
      setError(cause instanceof AuthRequestError ? cause.message : 'Could not start an anonymous session. Try again.');
      setPending(false);
      onPendingChange?.(false);
    }
  }

  return (
    <div className={styles.entry}>
      <button type="button" onClick={() => void start()} disabled={disabled || pending}>
        <HugeiconsIcon icon={AnonymousIcon} size={18} aria-hidden />
        {pending ? 'Starting session…' : 'Continue anonymously'}
      </button>
      {error && (
        <p className="form-message form-message-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
