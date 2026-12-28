import { invoke } from '@tauri-apps/api/core';
import {
  readP2pIceServers, readP2pReceived, type P2pEnvelope, type P2pScope,
} from '../../../packages/contracts/room-p2p-signals';

export function isDesktopPeerConflict(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'status' in error && error.status === 409;
}

export async function sendP2pSignal(roomId: string, envelope: P2pEnvelope) {
  const result: unknown = await invoke('desktop_send_peer_signal', { roomId, envelope });
  if (!result || typeof result !== 'object' || !('sent' in result) || result.sent !== true)
    throw new Error('Peer signaling failed.');
}

export async function receiveP2pSignals(roomId: string, scope: P2pScope, peerId?: string) {
  const result: unknown = await invoke('desktop_receive_peer_signals', {
    roomId, ...scope, peerId: peerId ?? null,
  });
  if (!result || typeof result !== 'object' || !('signals' in result) ||
    !Array.isArray(result.signals) || result.signals.length > 8 || !('iceServers' in result))
    throw new Error('Invalid peer signaling response.');
  const signals = result.signals.map(readP2pReceived);
  const iceServers = readP2pIceServers(result.iceServers);
  if (signals.some((signal) => signal === null) || !iceServers) throw new Error('Invalid peer signaling response.');
  return { signals: signals.filter((signal) => signal !== null), iceServers };
}
