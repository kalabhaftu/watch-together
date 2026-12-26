export function DesktopPlaybackDuckingControl({ enabled, onChange }: {
  enabled: boolean;
  onChange(enabled: boolean): void;
}) {
  return (
    <label className="desktop-playback-loop">
      <input type="checkbox" checked={enabled} onChange={(event) => onChange(event.currentTarget.checked)} />
      Lower playback volume while others speak
    </label>
  );
}
