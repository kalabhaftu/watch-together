declare module 'webtorrent' {
  export interface TorrentFile {
    name: string;
    path?: string;
    length: number;
    stream(range: { start: number; end: number }): ReadableStream<Uint8Array>;
    arrayBuffer(range: { start: number; end: number }): Promise<ArrayBuffer>;
  }
  export interface Torrent {
    files: TorrentFile[];
    on(event: 'error', listener: (error: Error) => void): this;
  }
  export default class WebTorrent {
    constructor(options: {
      maxConns: number; dht: boolean; lsd: boolean; utPex: boolean; webSeeds: boolean;
      natUpnp: boolean; natPmp: boolean;
      tracker: { announce: string[]; rtcConfig: { iceServers: RTCIceServer[] } };
    });
    on(event: 'error', listener: (error: Error) => void): this;
    add(id: string, options: {
      announce: string[]; private: boolean; deselect: boolean; destroyStoreOnDestroy: boolean; path: string;
    }, ready: (torrent: Torrent) => void): Torrent;
    destroy(callback?: (error?: Error) => void): void;
  }
}
