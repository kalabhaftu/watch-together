import { isRoomInviteToken } from '../../../../../packages/contracts/room-invite-token';

export function readInviteToken(value: string, origin: string): string | null {
  try {
    const link = new URL(value, origin);
    if (link.origin !== origin || link.username || link.password || link.pathname !== '/join' || link.search)
      return null;
    const token = link.hash.replace(/^#(?:invite=)?/, '');
    return isRoomInviteToken(token) ? token : null;
  } catch {
    return null;
  }
}
