import { type NextRequest } from 'next/server';
import { isGuestRoomId } from '../../../../../../../../../packages/contracts/room-guest';
import { readGuestPlaybackCommand } from '../../../../../../../../../packages/contracts/room-guest-playback';
import { readPlaybackRequestId } from '../../../../../../../../../packages/contracts/room-playback-request';
import { readPlaybackResponse } from '../../../../../../../../../packages/contracts/room-playback';
import { buildApiUrl, isSameOriginWrite, proxyJson, readLimitedJson } from '../../../../proxy-http';
import { guestCookieHeader } from '../../../guest-cookie';

export async function POST(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action: id } = await params;
  if (!isGuestRoomId(id)) return proxyJson({ message: 'Room not found.' }, 404);
  if (!isSameOriginWrite(request)) return proxyJson({ message: 'This request is not allowed.' }, 403);
  const cookie = guestCookieHeader(request);
  if (!cookie) return proxyJson({ message: 'Guest access expired or was revoked.' }, 401);
  const input = await readLimitedJson(request, 1024).catch(() => null);
  const requestId = readPlaybackRequestId(input);
  const command = readGuestPlaybackCommand(input);
  if (!command) return proxyJson({ message: 'Invalid playback command.' }, 400);
  const url = buildApiUrl(`/room-guest/${id}/playback/command`);
  if (!url) return proxyJson({ message: 'The room service is unavailable.' }, 503);
  try {
    const result = await fetch(url, {
      method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { cookie, origin: request.headers.get('origin') ?? '', 'content-type': 'application/json' },
      body: JSON.stringify({ ...command, ...(requestId ? { requestId } : {}) }),
    });
    const data: unknown = await result.json().catch(() => null);
    if (!result.ok) {
      const messages: Record<number, string> = {
        401: 'Guest access expired or was revoked.', 403: 'The host has disabled guest playback controls.',
        409: 'Playback changed. Please try again.', 400: 'Invalid playback command.',
      };
      return proxyJson({ message: messages[result.status] ?? 'The room service is unavailable.' }, result.status);
    }
    const response = readPlaybackResponse(data, id);
    if (!response?.playback || response.playback.source.kind !== 'url') {
      return proxyJson({ message: 'The room service returned an unexpected response.' }, 502);
    }
    return proxyJson(response);
  } catch {
    return proxyJson({ message: 'The room service is unavailable.' }, 503);
  }
}
