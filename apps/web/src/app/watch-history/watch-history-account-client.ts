import { isWatchHistoryId } from '../../../../../packages/contracts/watch-history';
import { authRequest, readPublicUser } from '../auth-client';

export async function getWatchHistoryAccountId(): Promise<string | null> {
  try {
    const user = readPublicUser(await authRequest('me', 'GET'));
    return user && isWatchHistoryId(user.id) ? user.id.toLowerCase() : null;
  } catch {
    return null;
  }
}
