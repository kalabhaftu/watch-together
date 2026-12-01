import { RoomRequestError } from '../../../room-request';

export function roomAudioErrorMessage(error: unknown): string {
  if (error instanceof RoomRequestError) {
    if (error.status === 401) return 'Sign in again to join room voice.';
    if (error.status === 403) return 'Only current room members can join voice.';
    if (error.status === 404 || error.status === 503) return 'Voice is unavailable right now. The service may not be configured yet.';
    if (error.status === 429) return 'Too many voice requests. Wait a moment, then try again.';
    if (error.status === 502) return 'The voice service returned invalid connection information.';
    if (error.status === 0) return 'The voice service could not be reached. Check your connection and try again.';
    return 'Could not start room voice. Try again.';
  }

  const name = typeof error === 'object' && error !== null && 'name' in error && typeof error.name === 'string'
    ? error.name
    : '';
  if (name === 'MediaUnavailableError') return 'This browser cannot access a microphone. Use a current browser over HTTPS or localhost.';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Microphone access was blocked. Allow it in your browser site settings, then choose Try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was found. Connect a microphone, then choose Try again.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return 'The microphone could not start. Check that it is connected and not busy in another app, then try again.';
  }
  return 'Could not join voice or start the microphone. Check browser permissions and try again.';
}
