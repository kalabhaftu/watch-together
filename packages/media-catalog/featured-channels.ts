import type { VideoEntry } from './video-directory';

// Public broadcaster streams listed by the IPTV community. Availability varies.
export const featuredChannels: VideoEntry[] = [
  {
    id: 'france24-en', title: 'France 24 English', category: 'News',
    url: 'https://live.france24.com/hls/live/2037218/F24_EN_HI_HLS/master_5000.m3u8',
  },
  {
    id: 'dw-news', title: 'DW News', category: 'News',
    url: 'https://dwamdstream103.akamaized.net/hls/live/2015526/dwstream103/index.m3u8',
  },
];
