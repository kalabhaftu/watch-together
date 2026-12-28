export type VideoDiagnostics = {
  dimensions: { width: number; height: number } | null;
  duration: number | null;
  bufferedAhead: number | null;
  playbackRate: number;
  frames: { total: number; dropped: number } | null;
};

export function readVideoDiagnostics(video: HTMLVideoElement): VideoDiagnostics {
  const currentTime = video.currentTime;
  let bufferedAhead: number | null = Number.isFinite(currentTime) ? 0 : null;
  if (bufferedAhead !== null) {
    for (let index = 0; index < video.buffered.length; index++) {
      const start = video.buffered.start(index);
      const end = video.buffered.end(index);
      if (currentTime >= start && currentTime <= end) {
        bufferedAhead = Math.max(0, end - currentTime);
        break;
      }
    }
  }
  const quality = typeof video.getVideoPlaybackQuality === 'function' ? video.getVideoPlaybackQuality() : null;
  return {
    dimensions: video.videoWidth > 0 && video.videoHeight > 0 ? { width: video.videoWidth, height: video.videoHeight } : null,
    duration: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null,
    bufferedAhead,
    playbackRate: video.playbackRate,
    frames: quality ? { total: quality.totalVideoFrames, dropped: quality.droppedVideoFrames } : null,
  };
}
