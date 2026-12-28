export { HlsAudioSourceSwitcher } from '../../../../../packages/media-playback/hls-audio-source-switcher';
import { MEDIA_RENDITION_PROFILES } from '../../../../../packages/contracts/media-processing';

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const FIRST_PARTY_MASTER = new RegExp(`^/api/(?:media-library/${ID}|room-media/${ID}/${ID})/hls/master\\.m3u8$`, 'i');
const AUDIO_PATH = /^\/([^/]+)\/audio_(\d+)\.m3u8$/;
const PROFILES = new Set<string>(MEDIA_RENDITION_PROFILES);

/** Accept only the separate VOD audio playlists emitted by our own processor. */
export function firstPartyAudioSources(masterUrl: string, tracks: readonly { id: number; url: string }[]): Map<number, string> {
  const sources = new Map<number, string>();
  try {
    const master = new URL(masterUrl, window.location.origin);
    if (master.origin !== window.location.origin || master.search || master.hash || !FIRST_PARTY_MASTER.test(master.pathname)) return sources;
    const prefix = master.pathname.slice(0, -'master.m3u8'.length);
    for (const track of tracks) {
      const url = new URL(track.url, master);
      if (url.origin !== master.origin || url.search || url.hash || !url.pathname.startsWith(prefix)) continue;
      const match = AUDIO_PATH.exec(`/${url.pathname.slice(prefix.length)}`);
      if (match && PROFILES.has(match[1]!) && Number(match[2]) === track.id) sources.set(track.id, url.href);
    }
  } catch { /* External or malformed sources do not support this mode. */ }
  return sources;
}
