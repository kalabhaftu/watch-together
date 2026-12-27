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


// Pasted links are parsed locally and never navigated to. The API validates the token.
export function readInviteInput(value: string, origin: string): string | null {
  const input = value.trim();
  if (isRoomInviteToken(input)) return input;
  try {
    const url = new URL(input, origin);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/join' || url.search) return null;
    const token = url.hash.replace(/^#(?:invite=)?/, '');
    return isRoomInviteToken(token) ? token : null;
  } catch { return null; }
}
