export function desktopRoomCaptureSettingsLabel(
  track: MediaStreamTrack | null,
  unavailableMessage: string,
): string {
  if (!track) return unavailableMessage;

  let settings: MediaTrackSettings;
  try {
    settings = track.getSettings();
  } catch {
    return 'The device did not report its capture settings.';
  }

  const dimensions = settings.width && settings.height
    ? `${settings.width} × ${settings.height}`
    : '';
  const frameRate = typeof settings.frameRate === 'number' && Number.isFinite(settings.frameRate) && settings.frameRate > 0
    ? `${Math.round(settings.frameRate)} fps`
    : '';
  const actual = [dimensions, frameRate].filter(Boolean).join(' · ');
  return actual ? `Actual capture: ${actual}.` : 'The device did not report capture dimensions.';
}
