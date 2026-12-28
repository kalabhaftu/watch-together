import { isHlsMediaSourceUrl } from '../../../packages/contracts/hls-playback';

export function isDesktopHlsMediaSourceUrl(value: string): boolean {
  return isHlsMediaSourceUrl(value) ||
    /^watch-private:\/\/localhost\/[a-f0-9]{64}\/hls\/master\.m3u8$/u.test(value);
}

export function privateHlsAudioSources(masterUrl: string, tracks: readonly { id: number; url: string }[]): Map<number, string> {
  const sources = new Map<number, string>();
  try {
    const master = new URL(masterUrl);
    const privateHost = (master.protocol === 'http:' && master.host === 'watch-private.localhost') ||
      (master.protocol === 'watch-private:' && master.host === 'localhost');
    if (!privateHost || master.username || master.password || master.search || master.hash ||
      !/^\/[a-f0-9]{64}\/hls\/master\.m3u8$/u.test(master.pathname)) return sources;
    const prefix = master.pathname.slice(0, -'master.m3u8'.length);
    for (const track of tracks) {
      if (!Number.isInteger(track.id) || track.id < 0 || track.id > 3) continue;
      const url = new URL(track.url, master);
      if (url.protocol !== master.protocol || url.host !== master.host || url.username || url.password ||
        url.search || url.hash || !url.pathname.startsWith(prefix)) continue;
      const path = url.pathname.slice(prefix.length);
      const match = /^(?:144p|240p|360p|480p|720p|1080p)\/audio_([0-3])\.m3u8$/u.exec(path);
      if (match && Number(match[1]) === track.id) sources.set(track.id, url.href);
    }
  } catch { /* Malformed or external sources do not support this mode. */ }
  return sources;
}
