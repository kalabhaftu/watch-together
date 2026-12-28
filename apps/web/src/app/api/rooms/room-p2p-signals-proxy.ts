import type { NextRequest } from 'next/server';
import { isP2pUuid, readP2pEnvelope, readP2pIceServers, readP2pReceived, readP2pScope } from '../../../../../../packages/contracts/room-p2p-signals';
import { buildApiUrl, isSameOriginWrite, proxyJson, readLimitedJson, readSessionCookie, requestOriginMatches } from '../proxy-http';
import { readRoomMessageReportJson } from './room-message-report-response';

export async function proxyP2pSignals(request: NextRequest, roomId: string, write: boolean) {
  const fail = (status: number) => proxyJson({ message: 'Peer signaling is unavailable or no longer authorized.' }, status);
  const origin = request.headers.get('origin');
  if (!isP2pUuid(roomId)) return fail(404);
  if (write ? !isSameOriginWrite(request) : origin !== null && !requestOriginMatches(request, origin)) return fail(403);
  const cookie = readSessionCookie(request);
  if (!cookie) return fail(401);
  const query = request.nextUrl.searchParams;
  let body: ReturnType<typeof readP2pEnvelope> = null;
  let scope: ReturnType<typeof readP2pScope> = null;
  let peerId: string | null = null;
  if (write) {
    if (query.size) return fail(400);
    try { body = readP2pEnvelope(await readLimitedJson(request, 65536)); } catch { return fail(400); }
    if (!body) return fail(400);
  } else {
    const raw = query.get('revision');
    peerId = query.get('peerId');
    if (query.size !== (peerId === null ? 2 : 3) || (peerId !== null && !isP2pUuid(peerId)) ||
      !raw || !/^\d{1,15}$/.test(raw)) return fail(400);
    scope = readP2pScope({ fingerprint: query.get('fingerprint'), revision: Number(raw) });
    if (!scope) return fail(400);
  }
  const endpoint = buildApiUrl(`/rooms/${roomId.toLowerCase()}/p2p-signals`);
  if (!endpoint) return fail(503);
  if (scope) {
    endpoint.searchParams.set('fingerprint', scope.fingerprint);
    endpoint.searchParams.set('revision', String(scope.revision));
    if (peerId) endpoint.searchParams.set('peerId', peerId.toLowerCase());
  }
  const headers = new Headers({ accept: 'application/json', cookie });
  if (origin) headers.set('origin', origin);
  if (body) headers.set('content-type', 'application/json');
  try {
    const response = await fetch(endpoint, { method: write ? 'POST' : 'GET', headers,
      ...(body ? { body: JSON.stringify(body) } : {}), cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(12000) });
    if (!response.ok) { await response.body?.cancel().catch(() => undefined); return fail(response.status >= 400 && response.status < 500 ? response.status : 503); }
    const data = await readRoomMessageReportJson(response, 512 * 1024);
    if (write) return data && typeof data === 'object' && 'sent' in data && data.sent === true ? proxyJson({ sent: true }) : fail(503);
    if (!data || typeof data !== 'object' || !('signals' in data) || !Array.isArray(data.signals) || data.signals.length > 8) return fail(503);
    const signals = data.signals.map(readP2pReceived);
    const iceServers = 'iceServers' in data ? readP2pIceServers(data.iceServers) : null;
    return iceServers && signals.every((signal) => signal !== null) ? proxyJson({ signals, iceServers }) : fail(503);
  } catch { return fail(503); }
}
