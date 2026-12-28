import type { Output } from 'mediabunny';
function computeTargetDimensions(width: number | undefined, height: number | undefined) {
  if (!width || !height || width <= 0 || height <= 0) return { width: 1280, height: 720 };
  const scale = Math.min(1, 1080 / height);
  const even = (n: number) => Math.max(2, Math.round(n * scale / 2) * 2);
  return { width: even(width), height: even(height) };
}

export const HLS_SEGMENT_DURATION_SECONDS = 1;

export function isHlsPublishSupported(): boolean {
  return typeof window !== 'undefined' && typeof VideoEncoder !== 'undefined' &&
    typeof MediaStreamTrack !== 'undefined';
}

export type HlsUpload = (name: string, body: ArrayBuffer, mimeType: string, signal: AbortSignal) => Promise<void>;

/** Encodes a captured stream into bounded, rolling CMAF HLS segments. */
export class HlsPublisher {
  private readonly abort = new AbortController();
  private output: Output | null = null;
  private stopped = false;

  constructor(private readonly options: {
    stream: MediaStream;
    upload: HlsUpload;
    onError?: (error: Error) => void;
  }) {}

  async start(): Promise<void> {
    if (!isHlsPublishSupported()) throw new Error('This browser cannot publish HLS using WebCodecs.');
    const video = this.options.stream.getVideoTracks()[0];
    const audio = this.options.stream.getAudioTracks()[0];
    if (!video) throw new Error('The stream has no video track.');
    const settings = video.getSettings();
    const { width, height } = computeTargetDimensions(settings.width, settings.height);
    const frameRate = Math.min(30, Math.max(15, Math.round(settings.frameRate || 30)));
    const mb = await import('mediabunny');
    const quality = new mb.Quality({ bitrate: 2_500_000 });
    const videoCodec = await mb.getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width, height, frameRate, quality });
    if (!videoCodec) throw new Error('No supported HLS video encoder is available.');
    const audioQuality = new mb.Quality({ bitrate: 128_000 });
    const audioSettings = audio?.getSettings();
    const audioCodec = audio ? await mb.getFirstEncodableAudioCodec(['aac', 'opus'], {
      numberOfChannels: audioSettings?.channelCount || 2,
      sampleRate: audioSettings?.sampleRate || 48000,
      quality: audioQuality,
    }) : null;
    if (audio && !audioCodec) throw new Error('No supported HLS audio encoder is available.');
    if (this.stopped) return;
    const target = new mb.PathedTarget('master.m3u8', (request) => new mb.BufferTarget({
      onFinalize: async (body) => {
        if (!this.stopped) await this.options.upload(request.path, body, request.mimeType, this.abort.signal);
      },
    }));
    const output = new mb.Output({
      format: new mb.HlsOutputFormat({
        segmentFormat: new mb.CmafOutputFormat(), targetDuration: HLS_SEGMENT_DURATION_SECONDS,
        live: true, maxLiveSegmentCount: 6,
      }),
      target,
    });
    this.output = output;
    const handleError = (error: unknown) => {
      if (this.stopped) return;
      this.options.onError?.(error instanceof Error ? error : new Error('HLS publishing failed.'));
      void this.stop();
    };
    const videoSource = new mb.MediaStreamVideoTrackSource(video as ConstructorParameters<typeof mb.MediaStreamVideoTrackSource>[0], {
      codec: videoCodec, quality, keyFrameInterval: HLS_SEGMENT_DURATION_SECONDS,
      sizeChangeBehavior: 'contain', transform: { width, height },
    }, { frameRate });
    void videoSource.errorPromise.catch(handleError);
    output.addVideoTrack(videoSource, { frameRate });
    if (audio && audioCodec) {
      const audioSource = new mb.MediaStreamAudioTrackSource(audio as ConstructorParameters<typeof mb.MediaStreamAudioTrackSource>[0], {
        codec: audioCodec, quality: audioQuality,
      });
      void audioSource.errorPromise.catch(handleError);
      output.addAudioTrack(audioSource);
    }
    try { await output.start(); } catch (error) { await this.stop(); throw error; }
  }

  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    this.abort.abort();
    const output = this.output;
    this.output = null;
    if (output) await output.cancel().catch(() => undefined);
  }
}
