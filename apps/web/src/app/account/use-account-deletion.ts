'use client';

import { useCallback, useState } from 'react';
import { AuthRequestError } from '../auth-client';
import { deleteAccount } from './account-deletion-client';
import { clearAccountOutboxesOnThisDevice } from './account-deletion-local-data';

export function useAccountDeletion(onSessionExpired: () => void, onDeleted: (localDataCleared: boolean) => void) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const remove = useCallback(async (currentPassword: string, accountId: string) => {
    setDeleting(true);
    setError('');
    try {
      await deleteAccount(currentPassword);
      const localDataCleared = await clearAccountOutboxesOnThisDevice(accountId);
      onDeleted(localDataCleared);
    } catch (caught) {
      if (caught instanceof AuthRequestError && caught.status === 401 && caught.message === 'Your sign-in expired.') {
        onSessionExpired();
      }
      setError(caught instanceof AuthRequestError
        ? caught.message
        : 'The account could not be deleted. Try again shortly.');
    } finally {
      setDeleting(false);
    }
  }, [onDeleted, onSessionExpired]);

  return { deleting, error, remove };
}
