'use client';

import { UserGroupIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useState } from 'react';
import { AuthRequestError, authRequest } from '../auth-client';
import styles from './guest-entry.module.css';

export function GuestEntry({
  disabled = false,
  primary = false,
  label = 'Continue as guest',
  destination,
  onStarted,
  onPendingChange,
}: {
  disabled?: boolean;
  primary?: boolean;
  label?: string;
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
      await authRequest('guest', 'POST');
      if (onStarted) onStarted();
      else window.location.replace(destination?.() ?? '/home');
    } catch (cause) {
      setError(cause instanceof AuthRequestError ? cause.message : 'Could not start a guest account. Try again.');
      setPending(false);
      onPendingChange?.(false);
    }
  }

  return (
    <div className={primary ? `${styles.entry} ${styles.primary}` : styles.entry}>
      <button className={primary ? 'button-primary' : undefined} type="button" onClick={() => void start()} disabled={disabled || pending}>
        <HugeiconsIcon icon={UserGroupIcon} size={18} aria-hidden />
        {pending ? 'Starting guest account…' : label}
      </button>
      {error && (
        <p className="form-message form-message-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
