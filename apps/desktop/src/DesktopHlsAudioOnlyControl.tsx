export function DesktopHlsAudioOnlyControl({ available, enabled, onChange }: {
  available: boolean;
  enabled: boolean;
  onChange(enabled: boolean): void;
}) {
  if (!available) return null;
  return <label className="field-label">
    <input type="checkbox" checked={enabled} onChange={(event) => onChange(event.currentTarget.checked)} />
    Audio only on this device
  </label>;
}
