import { AuthRequestError, authRequest } from '../auth-client';

export async function deleteAccount(currentPassword: string): Promise<void> {
  const result = await authRequest('account', 'DELETE', {
    currentPassword,
    confirmation: 'DELETE',
  });
  if (result !== null) {
    throw new AuthRequestError('The account service returned an unexpected response.', 502);
  }
}
