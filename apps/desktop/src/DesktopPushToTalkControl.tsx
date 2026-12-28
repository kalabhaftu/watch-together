import type { useDesktopPushToTalk } from './useDesktopPushToTalk';

export function DesktopPushToTalkControl({ control, connected, busy }: {
  control: ReturnType<typeof useDesktopPushToTalk>;
  connected: boolean;
  busy: boolean;
}) {
  if (!control.supported) return null;
  return (
    <div className="desktop-room-push-to-talk">
      <label>
        <input type="checkbox" checked={control.enabled} disabled={busy}
          onChange={(event) => control.changeEnabled(event.currentTarget.checked)} />
        Push to talk
      </label>
      <p className="field-hint">
        Enabling this requests microphone access and keeps the device ready while connected.
        Hold Ctrl+Shift+Space to speak. Turning this off leaves the microphone muted.
      </p>
      {control.enabled && connected && (
        <p role="status">{control.ready ? control.pressed ? 'Transmitting' : 'Push to talk is ready.' : 'Registering shortcut…'}</p>
      )}
      {control.error && <p className="desktop-room-voice-error" role="alert">{control.error}</p>}
    </div>
  );
}
