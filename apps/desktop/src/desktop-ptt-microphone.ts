import { LocalAudioTrack, Track, type Room } from 'livekit-client';
import { DesktopMicrophoneLevelProcessor } from './desktop-microphone-level-processor';

/** Acquire locally, then publish only after muting the track. */
export async function prepareDesktopPttMicrophone(
  room: Room, isCurrent: () => boolean,
): Promise<LocalAudioTrack | null> {
  if (!isCurrent()) return null;
  const existing = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
  if (existing) {
    if (!existing.isMuted || existing.mediaStreamTrack.readyState !== 'live') {
      throw new Error('The microphone must be muted and available before enabling push to talk.');
    }
    await room.localParticipant.unpublishTrack(existing, true);
  }

  if (!isCurrent()) return null;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access is unavailable.');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false,
  });
  const media = stream.getAudioTracks()[0];
  stream.getTracks().forEach((track) => { if (track !== media) track.stop(); });
  if (!media) throw new Error('No microphone track was provided.');
  // User-provided tracks prevent the SDK from silently reacquiring a device on unmute.
  const track = new LocalAudioTrack(media, media.getConstraints(), true);
  try {
    await track.mute();
    if (!isCurrent()) { track.stop(); return null; }
    await room.localParticipant.publishTrack(track, { source: Track.Source.Microphone });
    if (!isCurrent()) {
      await room.localParticipant.unpublishTrack(track, true);
      return null;
    }
    return track;
  } catch (cause) {
    track.stop();
    await room.localParticipant.unpublishTrack(track, true).catch(() => undefined);
    throw cause;
  }
}

export function silenceDesktopMicrophone(room: Room): void {
  // Close the media gate immediately, before queued SDK mute signaling completes.
  const track = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
  if (!track) return;
  const processor = track.getProcessor();
  if (processor instanceof DesktopMicrophoneLevelProcessor) processor.setInputEnabled(false);
  track.mediaStreamTrack.enabled = false;
}

export function reopenDesktopMicrophone(room: Room): void {
  const track = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
  if (!track || track.isMuted || track.mediaStreamTrack.readyState !== 'live') {
    throw new Error('Microphone access ended.');
  }
  const processor = track.getProcessor();
  if (processor instanceof DesktopMicrophoneLevelProcessor) processor.setInputEnabled(true);
  track.mediaStreamTrack.enabled = true;
}
