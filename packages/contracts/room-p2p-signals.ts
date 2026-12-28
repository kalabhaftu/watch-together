export type P2pScope = { fingerprint: string; revision: number };
export type P2pSignal = { type: 'ping' } | { type: 'offer' | 'answer'; sdp: string } | { type: 'ice'; candidate: string; sdpMid: string | null; sdpMLineIndex: number | null };
export type P2pEnvelope = P2pScope & { peerId: string; targetUserId: string; signal: P2pSignal };
export type P2pReceived = { peerId: string; senderUserId: string; signal: P2pSignal };
export type P2pIceServer = { urls: string[]; username?: string; credential?: string };
export type P2pInbox = { signals: P2pReceived[]; iceServers: P2pIceServer[] };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const isP2pUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
export function readP2pScope(v: unknown): P2pScope | null {
  if (!record(v) || typeof v.fingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(v.fingerprint) ||
    typeof v.revision !== 'number' || !Number.isSafeInteger(v.revision) || v.revision < 0) return null;
  return { fingerprint: v.fingerprint, revision: v.revision };
}
export function readP2pSignal(v: unknown): P2pSignal | null {
  if (!record(v)) return null;
  if (v.type === 'ping' && Object.keys(v).length === 1) return { type: 'ping' };
  if ((v.type === 'offer' || v.type === 'answer') && typeof v.sdp === 'string' &&
    v.sdp.length > 0 && new TextEncoder().encode(v.sdp).byteLength <= 48000) return { type: v.type, sdp: v.sdp };
  if (v.type === 'ice' && typeof v.candidate === 'string' && v.candidate.length <= 4096 &&
    (v.sdpMid === null || typeof v.sdpMid === 'string' && v.sdpMid.length <= 128) &&
    (v.sdpMLineIndex === null || typeof v.sdpMLineIndex === 'number' && Number.isInteger(v.sdpMLineIndex) && v.sdpMLineIndex >= 0 && v.sdpMLineIndex <= 65535))
    return { type: 'ice', candidate: v.candidate, sdpMid: v.sdpMid, sdpMLineIndex: v.sdpMLineIndex };
  return null;
}
export function readP2pEnvelope(v: unknown): P2pEnvelope | null {
  if (!record(v)) return null;
  const scope = readP2pScope(v);
  const nested = readP2pSignal(v.signal);
  if (!scope || !nested || !isP2pUuid(v.peerId) || !isP2pUuid(v.targetUserId)) return null;
  return { ...scope, peerId: v.peerId.toLowerCase(), targetUserId: v.targetUserId.toLowerCase(), signal: nested };
}
export function readP2pReceived(v: unknown): P2pReceived | null {
  if (!record(v) || !isP2pUuid(v.peerId) || !isP2pUuid(v.senderUserId)) return null;
  const signal = readP2pSignal(v.signal);
  return signal ? { peerId: v.peerId.toLowerCase(), senderUserId: v.senderUserId.toLowerCase(), signal } : null;
}
export function readP2pIceServers(value: unknown): P2pIceServer[] | null {
  if (!Array.isArray(value) || value.length > 8) return null;
  const result: P2pIceServer[] = [];
  for (const entry of value) {
    if (!record(entry) || !Array.isArray(entry.urls) || entry.urls.length < 1 || entry.urls.length > 8 ||
      !entry.urls.every((url: unknown) => typeof url === 'string' && url.length <= 256 &&
        /^(stun|stuns|turn|turns):[a-z0-9.\[\]:-]+(?:\?transport=(udp|tcp))?$/i.test(url))) return null;
    const turn = entry.urls.some((url: string) => /^turns?:/i.test(url));
    if (turn && (typeof entry.username !== 'string' || entry.username.length > 160 ||
      typeof entry.credential !== 'string' || entry.credential.length > 256)) return null;
    result.push({ urls: entry.urls as string[], ...(turn ? { username: entry.username as string, credential: entry.credential as string } : {}) });
  }
  return result;
}
