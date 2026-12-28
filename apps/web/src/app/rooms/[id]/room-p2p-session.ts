import type { P2pIceServer, P2pReceived, P2pScope, P2pSignal } from '../../../../../../packages/contracts/room-p2p-signals';
import { PeerFileReader, servePeerFile } from './room-p2p-file-channel';
import { RoomP2pPeer } from './room-p2p-peer';
import { openPeerRangeBridge } from './room-p2p-range-bridge';
import { receiveP2pSignals, sendP2pSignal } from './room-p2p-signals-client';
import { RoomRequestError } from '../../room-request';

type Peer = { link: RoomP2pPeer; userId: string; leaseUntil: number };
type SessionOptions = P2pScope & {
  roomId: string; ownerId: string; isOwner: boolean; file: File | null;
  onReady(url: string): void; onError(message: string): void;
};

/** Signaling contains SDP/ICE only. File slices travel over the peer data channel. */
export class RoomP2pSession {
  private peers = new Map<string, Peer>();
  private closed = false;
  private timer: number | undefined;
  private deadline: number | undefined;
  private reader: PeerFileReader | null = null;
  private bridge: Awaited<ReturnType<typeof openPeerRangeBridge>> | null = null;
  private lastLease = 0;
  private viewerPeerId: string | null = null;
  private revisionConflictSince: number | null = null;
  constructor(private readonly options: SessionOptions) {}

  /** Keep established media channels across play, pause and seek commands. */
  updateRevision(revision: number): boolean {
    if (revision === this.options.revision) return true;
    this.options.revision = revision;
    this.lastLease = 0;
    if (!this.options.isOwner) return this.bridge !== null;
    for (const peer of [...this.peers.values()]) if (!peer.link.connected) peer.link.close();
    return true;
  }
  private async send(userId: string, peerId: string, signal: P2pSignal) {
    for (let attempt = 0; ; attempt++) {
      if (this.closed) throw new Error('Peer session closed.');
      const { roomId, fingerprint, revision } = this.options;
      try {
        await sendP2pSignal(roomId, { fingerprint, revision, targetUserId: userId, peerId, signal });
        return;
      } catch (error) {
        if (!(error instanceof RoomRequestError) || error.status !== 409 || attempt >= 5 || this.closed) throw error;
        await new Promise<void>((resolve) => window.setTimeout(resolve, 1000));
      }
    }
  }
  private fail(message = 'Peer sharing disconnected. Use the matching file or host stream, or retry.') {
    if (this.closed) return;
    this.stop(); this.options.onError(message);
  }
  private createPeer(userId: string, peerId: string, servers: P2pIceServer[]) {
    const key = `${userId}:${peerId}`;
    const existing = this.peers.get(key);
    if (existing) return existing;
    const link = new RoomP2pPeer(servers, (signal) => this.send(userId, peerId, signal), (channel) => {
      if (this.options.isOwner && this.options.file) {
        servePeerFile(channel, this.options.file, () => !this.closed && Date.now() < peer.leaseUntil, link.close);
      } else if (!this.options.isOwner) {
        this.reader = new PeerFileReader(channel, (meta) => {
          const reader = this.reader;
          if (!reader || this.closed) return;
          void openPeerRangeBridge(reader, meta).then((bridge) => {
            if (this.closed) { bridge.close(); return; }
            this.bridge?.close(); this.bridge = bridge;
            if (this.deadline !== undefined) window.clearTimeout(this.deadline);
            this.options.onReady(bridge.url);
          }).catch(() => this.fail('Peer playback requires an active service worker in a secure context.'));
        }, () => this.fail());
      } else channel.close();
    }, () => {
      this.peers.delete(key);
      if (!this.options.isOwner && !this.closed) this.fail();
    });
    const peer: Peer = { link, userId, leaseUntil: Date.now() + 12000 };
    this.peers.set(key, peer);
    return peer;
  }
  private async receive(signal: P2pReceived, servers: P2pIceServer[]) {
    const { senderUserId, peerId } = signal;
    const key = `${senderUserId}:${peerId}`;
    if (this.options.isOwner) {
      if (senderUserId === this.options.ownerId) return;
      let peer = this.peers.get(key);
      if (signal.signal.type === 'offer') {
        peer?.link.close();
        if (this.peers.size >= 4) return;
        peer = this.createPeer(senderUserId, peerId, servers);
      }
      if (peer) {
        try { await peer.link.receive(signal.signal); } catch { peer.link.close(); }
      }
    } else if (senderUserId === this.options.ownerId && peerId === this.viewerPeerId) {
      const peer = this.peers.get(key);
      if (peer) await peer.link.receive(signal.signal);
    }
  }
  private async poll() {
    if (this.closed) return;
    const { roomId, fingerprint, revision } = this.options;
    try {
      const inbox = await receiveP2pSignals(roomId, { fingerprint, revision }, this.viewerPeerId ?? undefined);
      if (this.closed) return;
      this.revisionConflictSince = null;
      for (const signal of inbox.signals) {
        if (this.closed) return;
        await this.receive(signal, inbox.iceServers);
      }
      if (this.options.isOwner && Date.now() - this.lastLease >= 4000) {
        this.lastLease = Date.now();
        for (const [key, peer] of [...this.peers]) {
          const peerId = key.slice(key.indexOf(':') + 1);
          try {
            await this.send(peer.userId, peerId, { type: 'ping' });
            peer.leaseUntil = Date.now() + 12000;
          } catch { peer.link.close(); }
        }
      }
    } catch (error) {
      if (this.closed) return;
      if (error instanceof RoomRequestError && error.status === 409) {
        this.revisionConflictSince ??= Date.now();
        if (Date.now() - this.revisionConflictSince < 8000) {
          this.timer = window.setTimeout(() => void this.poll(), 1000); return;
        }
      }
      this.fail('Peer signaling or room authorization is unavailable. Use the host stream or matching file.'); return;
    }
    if (!this.closed) this.timer = window.setTimeout(() => void this.poll(), 1500);
  }
  async start() {
    if (!('RTCPeerConnection' in window)) { this.fail('This browser does not support peer connections.'); return; }
    if (!this.options.isOwner && (!window.isSecureContext || !navigator.serviceWorker?.controller)) {
      this.fail('Peer playback requires an active service worker in a secure context.'); return;
    }
    if (this.options.isOwner) { void this.poll(); return; }
    try {
      const { roomId, ownerId, fingerprint, revision } = this.options;
      const peerId = crypto.randomUUID();
      this.viewerPeerId = peerId;
      const inbox = await receiveP2pSignals(roomId, { fingerprint, revision }, peerId);
      if (this.closed) return;
      const peer = this.createPeer(ownerId, peerId, inbox.iceServers);
      this.deadline = window.setTimeout(() => this.fail('Peer connection timed out. Check network connectivity or use the host stream.'), 25000);
      await peer.link.offer();
      if (!this.closed) this.timer = window.setTimeout(() => void this.poll(), 1000);
    } catch { this.fail(); }
  }
  stop() {
    if (this.closed) return;
    this.closed = true;
    if (this.timer !== undefined) window.clearTimeout(this.timer);
    if (this.deadline !== undefined) window.clearTimeout(this.deadline);
    this.bridge?.close(); this.bridge = null;
    this.reader?.close(); this.reader = null;
    for (const peer of [...this.peers.values()]) peer.link.close();
    this.peers.clear();
  }
}
