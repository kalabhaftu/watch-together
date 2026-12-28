import type { useDesktopPeerPlayback } from './useDesktopPeerPlayback';

export function DesktopPeerPlaybackControls({ owner, hasFile, peer }: {
  owner: boolean; hasFile: boolean; peer: ReturnType<typeof useDesktopPeerPlayback>;
}) {
  const active = peer.phase === 'hosting' || peer.phase === 'connecting' || peer.phase === 'connected';
  const status = peer.phase === 'hosting' ? 'Sharing file ranges with room members.'
    : peer.phase === 'connecting' ? 'Connecting to the room host…'
      : peer.phase === 'connected' ? 'Connected to the host’s file.'
        : owner && !hasFile ? 'Select the matching file to share it directly.'
          : 'Direct file sharing can reveal your network address to peers.';
  return <section className="desktop-hls-controls" aria-label="Direct file sharing">
    <p role="status">{status}</p>
    {active ? <button className="secondary-button" type="button" onClick={peer.stop}>Stop direct sharing</button>
      : <button className="secondary-button" type="button" disabled={owner && !hasFile} onClick={peer.start}>
        {owner ? 'Share file directly' : 'Connect to host file'}
      </button>}
    {peer.error && <p role="alert">{peer.error}</p>}
  </section>;
}
