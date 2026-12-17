import type { CameraCaptureQualityProfile } from '../../../packages/contracts/camera-capture-quality';
import type { ScreenShareQualityProfile } from '../../../packages/contracts/screen-share-quality';

type ScreenCaptureMediaDevices = MediaDevices & {
  getDisplayMedia?: (constraints?: DisplayMediaStreamOptions) => Promise<MediaStream>;
};

function liveVideoTrack(stream: MediaStream): MediaStreamTrack | null {
  return stream.getVideoTracks().find((track) => track.readyState === 'live') ?? null;
}

function stopStreamTracks(stream: MediaStream): void {
  stopDesktopRoomCapture(stream.getTracks());
}

function captureErrorMessage(cause: unknown, kind: 'camera' | 'screen'): string {
  const name = cause instanceof DOMException ? cause.name : '';
  if (name === 'NotAllowedError') {
    return kind === 'screen'
      ? 'Screen sharing was cancelled or blocked. Choose Share screen and allow capture in the system picker.'
      : 'Camera access was blocked. Check Windows camera privacy permissions and try again.';
  }
  if (name === 'NotFoundError') {
    return kind === 'screen'
      ? 'No screen or window is available to share.'
      : 'No camera is available in this app session.';
  }
  if (name === 'NotReadableError') {
    return kind === 'screen'
      ? 'The selected screen could not be captured. Close other capture apps and try again.'
      : 'The camera is unavailable. Close other apps using it and try again.';
  }
  if (name === 'AbortError' && kind === 'screen') return 'Screen selection was cancelled.';
  if (name === 'NotSupportedError' && kind === 'screen') {
    return 'Screen capture is unavailable in this desktop session.';
  }
  return kind === 'screen'
    ? 'Screen sharing could not start. Check capture permissions and try again.'
    : 'Camera capture could not start. Check camera permissions and try again.';
}

export async function captureDesktopRoomCamera(
  deviceId: string,
  profile: Pick<CameraCaptureQualityProfile, 'width' | 'height'>,
): Promise<MediaStreamTrack> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera capture is unavailable in this desktop session.');
  }

  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        ...(deviceId === 'default' ? {} : { deviceId: { exact: deviceId } }),
        width: { ideal: profile.width },
        height: { ideal: profile.height },
        frameRate: { ideal: 24, max: 30 },
      },
    });
    const track = liveVideoTrack(stream);
    if (!track) {
      stopStreamTracks(stream);
      throw new Error('The camera did not provide a live video track.');
    }
    for (const extraTrack of stream.getTracks()) {
      if (extraTrack !== track) extraTrack.stop();
    }
    return track;
  } catch (cause) {
    if (stream) stopStreamTracks(stream);
    if (cause instanceof Error && cause.message === 'The camera did not provide a live video track.') throw cause;
    if (deviceId !== 'default' && cause instanceof DOMException && cause.name === 'NotFoundError') {
      throw new Error('The selected camera is unavailable. Choose another camera and try again.');
    }
    throw new Error(captureErrorMessage(cause, 'camera'));
  }
}

export async function captureDesktopRoomScreen(
  includeAudio: boolean,
  profile: ScreenShareQualityProfile,
): Promise<MediaStreamTrack[]> {
  const mediaDevices = navigator.mediaDevices as ScreenCaptureMediaDevices | undefined;
  if (!mediaDevices?.getDisplayMedia) {
    throw new Error('Screen capture is unavailable in this desktop session.');
  }

  let stream: MediaStream | null = null;
  try {
    stream = await mediaDevices.getDisplayMedia({
      video: {
        width: { ideal: profile.width },
        height: { ideal: profile.height },
        frameRate: { ideal: profile.maxFrameRate, max: profile.maxFrameRate },
      },
      audio: includeAudio,
    });
    const videoTrack = liveVideoTrack(stream);
    if (!videoTrack) {
      stopStreamTracks(stream);
      throw new Error('The selected screen did not provide a live video track.');
    }
    videoTrack.contentHint = 'detail';
    return stream.getTracks().filter((track) => track.readyState === 'live');
  } catch (cause) {
    if (stream) stopStreamTracks(stream);
    if (cause instanceof Error && cause.message === 'The selected screen did not provide a live video track.') throw cause;
    throw new Error(captureErrorMessage(cause, 'screen'));
  }
}

export function stopDesktopRoomCapture(tracks: readonly MediaStreamTrack[]): void {
  for (const track of tracks) {
    try {
      track.stop();
    } catch {
      // Keep releasing the other tracks if one browser track has already ended.
    }
  }
}
