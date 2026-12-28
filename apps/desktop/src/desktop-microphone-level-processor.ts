/** Attenuates only the outgoing microphone; the room owns the audio context and input. */
export class DesktopMicrophoneLevelProcessor {
  readonly name = 'watch-microphone-level';
  processedTrack?: MediaStreamTrack;
  private source?: MediaStreamAudioSourceNode;
  private gain?: GainNode;
  private destination?: MediaStreamAudioDestinationNode;
  private context?: AudioContext;
  private input?: MediaStreamTrack;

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
    this.input = track;
    try {
      this.source = audioContext.createMediaStreamSource(new MediaStream([track]));
      this.gain = audioContext.createGain();
      this.gain.gain.value = this.level;
      this.destination = audioContext.createMediaStreamDestination();
      this.source.connect(this.gain);
      this.gain.connect(this.destination);
      this.processedTrack = this.destination.stream.getAudioTracks()[0];
      if (!this.processedTrack) throw new Error('Audio processing could not start.');
      this.processedTrack.enabled = track.enabled;
    } catch (cause) {
      await this.destroy();
      throw cause;
    }
  }

  async restart(options: { track: MediaStreamTrack; audioContext: AudioContext }) {
    await this.destroy();
    await this.init(options);
  }

  setLevel(level: number) {
    this.level = level;
    if (this.gain && this.context) this.gain.gain.setTargetAtTime(level, this.context.currentTime, 0.015);
  }

  /** Gate the original capture as well as the processed output during a mute. */
  setInputEnabled(enabled: boolean) {
    if (this.input) this.input.enabled = enabled;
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
    this.input = undefined;
  }
}
