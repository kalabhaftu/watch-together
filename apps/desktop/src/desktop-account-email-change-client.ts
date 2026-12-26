import { invoke } from '@tauri-apps/api/core';

/** The confirmation token is delivered to the new address and never returned here. */
export async function requestDesktopAccountEmailChange(email: string, currentPassword: string): Promise<void> {
  await invoke<void>('desktop_request_account_email_change', { email, currentPassword });
}

export function accountEmailChangeError(error: unknown): string {
  const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : null;
  if (status === 401) return 'Your current password or sign-in session was not accepted. Check your password and try again.';
  if (status === 403) return 'A verified account is required to change email.';
  if (status === 429) return 'Too many requests. Try again later.';
  if (status === 503) return 'Email delivery is temporarily unavailable. Try again later or contact the server administrator.';
  if (status === 400) return 'Check the email address and current password.';
  return 'Could not request an email change. Check your connection and try again.';
}
