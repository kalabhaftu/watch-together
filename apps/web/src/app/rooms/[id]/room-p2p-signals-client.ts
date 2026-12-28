import { readP2pIceServers, readP2pReceived, type P2pEnvelope, type P2pScope } from '../../../../../../packages/contracts/room-p2p-signals';
import { roomRequest, RoomRequestError } from '../../room-request';

const path = (roomId: string) => `/api/rooms/${encodeURIComponent(roomId)}/p2p-signals`;
export async function sendP2pSignal(roomId: string, envelope: P2pEnvelope) {
  const result = await roomRequest(path(roomId), 'POST', envelope);
  if (!result || typeof result !== 'object' || !('sent' in result) || result.sent !== true)
    throw new RoomRequestError('Peer signaling failed.', 502);
}
export async function receiveP2pSignals(roomId: string, scope: P2pScope, peerId?: string) {
  const query = new URLSearchParams({ fingerprint: scope.fingerprint, revision: String(scope.revision) });
  if (peerId) query.set('peerId', peerId);
  const result = await roomRequest(`${path(roomId)}?${query}`, 'GET');
  if (!result || typeof result !== 'object' || !('signals' in result) || !Array.isArray(result.signals) || result.signals.length > 8)
    throw new RoomRequestError('Invalid peer signals.', 502);
  const signals = result.signals.map(readP2pReceived);
  if (signals.some((signal) => signal === null)) throw new RoomRequestError('Invalid peer signal.', 502);
  const iceServers = 'iceServers' in result ? readP2pIceServers(result.iceServers) : null;
  if (!iceServers) throw new RoomRequestError('Invalid peer ICE configuration.', 502);
  return { signals: signals.filter((signal) => signal !== null), iceServers };
}
