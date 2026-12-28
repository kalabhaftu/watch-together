import { createHmac } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import { readP2pIceServers, type P2pIceServer } from '../../../../packages/contracts/room-p2p-signals.js';

export function p2pIceServers(userId: string): P2pIceServer[] {
  const split = (value: string | undefined) => value?.split(',').map((entry) => entry.trim()).filter(Boolean) ?? [];
  const stun = split(process.env.P2P_STUN_URLS), turn = split(process.env.P2P_TURN_URLS);
  const secret = process.env.P2P_TURN_SHARED_SECRET?.trim();
  if (turn.length && (!secret || secret.length < 32)) throw new ServiceUnavailableException('Peer TURN configuration is invalid.');
  const servers: P2pIceServer[] = [];
  if (stun.length) servers.push({ urls: stun });
  if (turn.length && secret) {
    const username = `${Math.floor(Date.now() / 1000) + 600}:${userId}`;
    servers.push({ urls: turn, username, credential: createHmac('sha1', secret).update(username).digest('base64') });
  }
  const valid = readP2pIceServers(servers);
  if (!valid) throw new ServiceUnavailableException('Peer ICE configuration is invalid.');
  return valid;
}
