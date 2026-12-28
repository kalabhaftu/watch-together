type TransportStatus = 'disconnected' | 'connecting' | 'connected' | 'unavailable';

type NekoClientPort = {
  readonly connected: boolean;
  readonly controlling: boolean;
  readonly session: { profile: { can_host: boolean } } | null;
  readonly state: {
    screen: { size: { width: number; height: number } };
    connection: { status: 'disconnected' | 'connecting' | 'connected' };
    control: { locked: boolean; host_id: string | null };
  };
  readonly input: {
    move(x: number, y: number): void;
    button(button: number, down: boolean): void;
    scroll(x: number, y: number, control: boolean): void;
    key(keysym: number, down: boolean): void;
  };
  readonly store: { subscribe(listener: () => void): () => void };
  readonly transport: {
    attach(container: HTMLElement): () => void;
    on(event: 'state', listener: (state: { status: TransportStatus }) => void): () => void;
    on(event: 'error', listener: () => void): () => void;
  };
  setUrl(url: string): void;
  authenticate(token?: string, options?: { signal?: AbortSignal }): Promise<void>;
  connect(): void;
  disconnect(): void;
  request(): void;
  release(): void;
  play(): Promise<void>;
  mute(): void;
  unmute(): void;
  setVolume(value: number): void;
};

export type NekoViewerClient = { client: NekoClientPort; inputChannel(): RTCDataChannel | null };

/** Bind the SDK's input channel without exposing its clipboard or file-transfer APIs. */
export function createNekoViewerClient<T extends { input: { bind(channel: RTCDataChannel | null): void } }>(
  supported: boolean, createTransport: () => T, createClient: (transport: T) => NekoClientPort,
): NekoViewerClient {
  if (!supported) throw new Error('This device does not support shared browser WebRTC video.');
  const transport = createTransport();
  let channel: RTCDataChannel | null = null;
  const bind = transport.input.bind.bind(transport.input);
  transport.input.bind = (next) => { channel = next; bind(next); };
  return { client: createClient(transport), inputChannel: () => channel };
}
