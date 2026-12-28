import type { P2pIceServer, P2pSignal } from '../../../../../../packages/contracts/room-p2p-signals';

/** One offerer (viewer), one answerer (owner), with ordered signaling. */
export class RoomP2pPeer {
  private readonly pc: RTCPeerConnection;
  private candidates: RTCIceCandidateInit[] = [];
  private remoteCandidates: RTCIceCandidateInit[] = [];
  private descriptionSent = false;
  private closed = false;
  private sendQueue = Promise.resolve();
  private connectionTimer: number;
  private channelAccepted = false;
  get connected() { return this.pc.connectionState === 'connected'; }

  constructor(servers: P2pIceServer[], private readonly send: (signal: P2pSignal) => Promise<void>,
    private readonly onChannel: (channel: RTCDataChannel) => void, private readonly onClose: () => void) {
    this.pc = new RTCPeerConnection({ iceServers: servers });
    this.connectionTimer = window.setTimeout(this.close, 25000);
    this.pc.ondatachannel = (event) => {
      if (this.channelAccepted || event.channel.label !== 'watch-file-range' || !event.channel.ordered) {
        event.channel.close(); return;
      }
      this.channelAccepted = true;
      this.onChannel(event.channel);
    };
    this.pc.onicecandidate = ({ candidate }) => {
      if (!candidate || this.closed) return;
      const ice = candidate.toJSON();
      if (!this.descriptionSent) this.candidates.push(ice);
      else this.sendIce(ice);
    };
    this.pc.onconnectionstatechange = () => {
      if (this.pc.connectionState === 'failed' || this.pc.connectionState === 'closed') this.close();
      else if (this.pc.connectionState === 'connected') window.clearTimeout(this.connectionTimer);
      else if (this.pc.connectionState === 'disconnected') {
        window.clearTimeout(this.connectionTimer);
        this.connectionTimer = window.setTimeout(this.close, 8000);
      }
    };
  }

  private sendIce(ice: RTCIceCandidateInit) {
    this.sendQueue = this.sendQueue.then(async () => {
      if (!this.closed) await this.send({ type: 'ice', candidate: ice.candidate ?? '',
        sdpMid: ice.sdpMid ?? null, sdpMLineIndex: ice.sdpMLineIndex ?? null });
    }).catch(() => this.close());
  }
  private async sendDescription(type: 'offer' | 'answer') {
    const description = this.pc.localDescription;
    if (!description?.sdp) throw new Error('Peer description unavailable.');
    await this.send({ type, sdp: description.sdp });
    this.descriptionSent = true;
    for (const ice of this.candidates.splice(0)) this.sendIce(ice);
  }
  async offer() {
    const channel = this.pc.createDataChannel('watch-file-range', { ordered: true });
    this.onChannel(channel);
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await this.sendDescription('offer');
  }
  async receive(signal: P2pSignal) {
    if (this.closed || signal.type === 'ping') return;
    if (signal.type === 'ice') {
      const candidate = { candidate: signal.candidate, sdpMid: signal.sdpMid, sdpMLineIndex: signal.sdpMLineIndex };
      if (!this.pc.remoteDescription) {
        if (this.remoteCandidates.length >= 128) throw new Error('Too many peer candidates.');
        this.remoteCandidates.push(candidate);
      } else await this.pc.addIceCandidate(candidate);
      return;
    }
    await this.pc.setRemoteDescription({ type: signal.type, sdp: signal.sdp });
    for (const candidate of this.remoteCandidates.splice(0)) await this.pc.addIceCandidate(candidate);
    if (signal.type === 'offer') {
      await this.pc.setLocalDescription(await this.pc.createAnswer());
      await this.sendDescription('answer');
    }
  }
  close = () => {
    if (this.closed) return;
    this.closed = true;
    window.clearTimeout(this.connectionTimer);
    this.pc.onicecandidate = null;
    this.pc.onconnectionstatechange = null;
    this.pc.close();
    this.onClose();
  };
}
