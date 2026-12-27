import { isHlsMediaSourceUrl } from '../../../packages/contracts/hls-playback';

export function isDesktopHlsMediaSourceUrl(value: string): boolean {
  return isHlsMediaSourceUrl(value) ||
    /^watch-private:\/\/localhost\/[a-f0-9]{64}\/hls\/master\.m3u8$/u.test(value);
}
