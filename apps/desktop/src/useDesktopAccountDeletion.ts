import { useCallback, useRef, useState } from 'react';
import { clearDesktopAccountOutboxesOnThisDevice } from './desktop-account-deletion-local-data';
import { deleteDesktopAccount } from './desktop-account-deletion-client';

type DesktopAccountDeletionOptions = {
  accountId: string;
  onDeleted(localDataCleared: boolean): void;
};

function readStatus(value: unknown): number | null {
  if (typeof value !== 'object' || value === null) return null;
  if ('status' in value && typeof value.status === 'number') return value.status;
  if ('statusCode' in value && typeof value.statusCode === 'number') return value.statusCode;
  if ('response' in value && typeof value.response === 'object' && value.response !== null) {
    const response = value.response;
    if ('status' in response && typeof response.status === 'number') return response.status;
  }
  return null;
}

function readCode(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null;
  if ('code' in value && typeof value.code === 'string') return value.code;
  return null;
}

function deletionErrorMessage(error: unknown): string {
  const code = readCode(error);
  if (code === 'ROOMS_REQUIRE_TRANSFER') {
    return 'Transfer ownership of every room you own before deleting your account. If you already transferred them, refresh your rooms and try again.';
  }
  if (code === 'ROOM_MEMBERSHIP_CHANGED') {
    return 'Room membership changed while deletion was being prepared. Refresh your rooms and try again when activity has settled.';
  }
  const status = readStatus(error);
  if (status === 409) {
    return 'Account or room state changed while deletion was being prepared. Refresh and try again.';
  }
  if (status === 401) {
    return 'Your current password or desktop sign-in session was not accepted. Check the password and try again. This does not sign you out.';
  }
  return 'Account deletion could not be completed. Check your connection and try again.';
}

export function useDesktopAccountDeletion({ accountId, onDeleted }: DesktopAccountDeletionOptions) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const deletingRef = useRef(false);

  const deleteAccount = useCallback(async (currentPassword: string) => {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setError('');

    try {
      await deleteDesktopAccount(currentPassword);
      let localDataCleared = false;
      try {
        localDataCleared = await clearDesktopAccountOutboxesOnThisDevice(accountId);
      } catch {
        localDataCleared = false;
      }
      onDeleted(localDataCleared);
    } catch (cause) {
      setError(deletionErrorMessage(cause));
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  }, [accountId, onDeleted]);

  return { deleting, error, clearError: () => setError(''), deleteAccount };
}
