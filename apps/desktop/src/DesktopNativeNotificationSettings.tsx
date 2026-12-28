import type { NativeNotificationSetting } from './desktop-native-notifications';

export function DesktopNativeNotificationSettings({ setting }: { setting: NativeNotificationSetting }) {
  return (
    <section className="desktop-notification-card" aria-labelledby="desktop-native-notifications-title">
      <h2 id="desktop-native-notifications-title">System notifications</h2>
      <p>Enable private Windows alerts on this device while Watch is running. Your notification preferences still apply.</p>
      {setting.available ? (
        <label>
          <input type="checkbox" checked={setting.enabled} onChange={(event) => setting.setEnabled(event.currentTarget.checked)} />
          Enable system notifications
        </label>
      ) : <p role="status">System notifications require a supported Windows installation, Start menu shortcut, and enabled Windows notifications.</p>}
      {setting.message && <p role="status">{setting.message}</p>}
    </section>
  );
}
