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
    <label className="media-source-options">
      <input type="checkbox" checked={enabled} onChange={(event) => onChange(event.currentTarget.checked)} />
      Lower playback volume when friends speak
      {!available && <small>Available for local video and YouTube playback.</small>}
    </label>
  );
}
