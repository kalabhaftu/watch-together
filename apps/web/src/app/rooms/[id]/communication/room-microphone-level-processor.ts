/** Attenuates a microphone track without owning the SDK's audio context or input track. */
export class MicrophoneLevelProcessor {
  readonly name = 'watch-microphone-level';
  processedTrack?: MediaStreamTrack;
  private source?: MediaStreamAudioSourceNode;
  private gain?: GainNode;
  private destination?: MediaStreamAudioDestinationNode;
  private context?: AudioContext;

  constructor(private level: number) {}

  async init({ track, audioContext }: { track: MediaStreamTrack; audioContext: AudioContext }) {
    if (!audioContext || audioContext.state === 'closed') throw new Error('Audio processing is unavailable.');
    if (audioContext.state !== 'running') {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          audioContext.resume(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('Audio processing could not start.')), 1500);
          }),
        ]);
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    }
    if (audioContext.state !== 'running') throw new Error('Audio processing could not start.');
    this.context = audioContext;
    try {
      this.source = audioContext.createMediaStreamSource(new MediaStream([track]));
      this.gain = audioContext.createGain();
      this.gain.gain.value = this.level;
      this.destination = audioContext.createMediaStreamDestination();
      this.source.connect(this.gain);
      this.gain.connect(this.destination);
      this.processedTrack = this.destination.stream.getAudioTracks()[0];
      if (!this.processedTrack) throw new Error('Audio processing could not start.');
    } catch (error) {
      await this.destroy();
      throw error;
    }
  }

  async restart(options: { track: MediaStreamTrack; audioContext: AudioContext }) {
    await this.destroy();
    await this.init(options);
  }

  setLevel(level: number) {
    this.level = level;
    if (this.gain && this.context) {
      this.gain.gain.setTargetAtTime(level, this.context.currentTime, 0.015);
    }
  }

  async destroy() {
    this.source?.disconnect();
    this.gain?.disconnect();
    this.destination?.disconnect();
    this.processedTrack?.stop();
    this.source = undefined;
    this.gain = undefined;
    this.destination = undefined;
    this.processedTrack = undefined;
    this.context = undefined;
  }
}
