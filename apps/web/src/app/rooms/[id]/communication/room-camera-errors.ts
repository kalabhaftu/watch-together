export function roomCameraErrorMessage(error: unknown): string {
  const name = typeof error === 'object' && error !== null && 'name' in error && typeof error.name === 'string'
    ? error.name
    : '';

  if (name === 'MediaUnavailableError') {
    return 'This browser cannot access a camera. Use a current browser over HTTPS or localhost.';
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Camera access was blocked. Allow it in your browser site settings, then try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was found. Connect a camera, then try again.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return 'The camera could not start. Check that it is connected and not busy in another app, then try again.';
  }
  if (name === 'OverconstrainedError') {
    return 'The camera cannot meet the requested settings. Choose another camera and try again.';
  }
  return 'Could not start the camera. Check browser permissions and try again.';
}
