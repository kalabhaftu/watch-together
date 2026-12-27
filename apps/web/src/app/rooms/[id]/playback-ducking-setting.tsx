'use client';

export function PlaybackDuckingSetting({
  enabled,
  available,
  onChange,
}: {
  enabled: boolean;
  available: boolean;
  onChange(enabled: boolean): void;
}) {
  return (
    <label className="playback-ducking-setting">
      <input type="checkbox" checked={enabled} onChange={(event) => onChange(event.currentTarget.checked)} />
      <span>Lower playback volume when friends speak</span>
      {!available && <small>Available for local video and YouTube playback.</small>}
    </label>
  );
}
