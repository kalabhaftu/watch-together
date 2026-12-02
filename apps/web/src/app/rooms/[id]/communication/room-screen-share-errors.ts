export function roomScreenShareErrorMessage(cause: unknown): string {
  if (!(cause instanceof Error)) {
    return 'Screen sharing could not start. Check your browser permissions and try again.';
  }

  switch (cause.name) {
    case 'MediaUnavailableError':
    case 'NotSupportedError':
    case 'DeviceUnsupportedError':
      return 'Screen sharing is unavailable in this browser. Try a supported desktop browser over a secure connection.';
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Screen sharing was cancelled or permission was denied. Choose a screen and allow sharing to continue.';
    case 'AbortError':
      return 'The screen selection was cancelled. Choose a screen to try again.';
    case 'NotFoundError':
      return 'No screen or window is available to share. Close the picker and try again.';
    case 'NotReadableError':
      return 'The selected screen could not be captured. Close other capture apps and try again.';
    case 'InvalidStateError':
      return 'Screen sharing must be started from this page. Choose a screen again.';
    default:
      return 'Screen sharing could not start. Check your browser permissions and try again.';
  }
}

export function roomScreenShareStopErrorMessage(): string {
  return 'Screen capture ended on this device, but the room could not confirm that sharing stopped. Reconnect if the share remains visible.';
}
