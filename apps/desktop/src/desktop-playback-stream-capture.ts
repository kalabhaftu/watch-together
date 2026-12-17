type CapturableVideo = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

export function captureMatchedVideoTracks(video: HTMLVideoElement): MediaStreamTrack[] {
  const capturable = video as CapturableVideo;
  const capture = capturable.captureStream ?? capturable.mozCaptureStream;
  if (!capture) {
    throw new Error('This app cannot stream a local video on this device. Continue with a matching local file.');
  }

  const tracks = capture.call(video).getTracks().filter((track) => track.readyState === 'live');
  if (!tracks.some((track) => track.kind === 'video')) {
    stopCapturedTracks(tracks);
    throw new Error('The selected local video did not provide a streamable video track.');
  }
  return tracks;
}

export function stopCapturedTracks(tracks: readonly MediaStreamTrack[]): void {
  for (const track of tracks) {
    try { track.stop(); } catch { /* Continue releasing the remaining captured tracks. */ }
  }
}
