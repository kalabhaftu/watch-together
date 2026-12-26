import { DesktopRoomChatClearControls } from './DesktopRoomChatClearControls';
import { useState } from 'react';
import { useDesktopRoomChatPermissions } from './useDesktopRoomChatPermissions';
import { useDesktopRoomPlaybackPermissions } from './useDesktopRoomPlaybackPermissions';

function PermissionSetting({ title, description, label, enabled, canManage, onUpdate }: {
  title: string;
  description: string;
  label: string;
  enabled: boolean | null;
  canManage: boolean;
  onUpdate(enabled: boolean): Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);

  async function change(next: boolean) {
    if (saving || !canManage) return;
    setSaving(true);
    setFeedback('');
    setFailed(false);
    try {
      await onUpdate(next);
      setFeedback('Setting saved.');
    } catch (error) {
      setFailed(true);
      const message = typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'
        ? error.message : 'The setting could not be saved. Try again.';
      setFeedback(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="room-settings-form">
      <h3>{title}</h3>
      <p className="field-hint">{description}</p>
      <label className="field-label">
        <input type="checkbox" checked={enabled ?? false} disabled={saving || !canManage || enabled === null}
          onChange={(event) => void change(event.currentTarget.checked)} /> {label}
      </label>
      {enabled === null ? <p className="field-hint">Permission settings are unavailable. Reconnecting…</p> : null}
      {feedback ? <p className={`room-settings-feedback${failed ? ' room-settings-feedback-error' : ''}`} role="status">{feedback}</p> : null}
    </div>
  );
}

export function DesktopRoomPermissionSettings({ roomId }: { roomId: string }) {
  const playback = useDesktopRoomPlaybackPermissions(roomId);
  const chat = useDesktopRoomChatPermissions(roomId);
  return (
    <article className="room-settings-card">
      <div className="card-heading"><div><h2>Member permissions</h2></div></div>
      <PermissionSetting title="Shared playback" description="Members and invited guests can play, pause, seek and change speed. Source, queue, repeat and stream management stay with the owner."
        label="Allow member and guest playback controls" enabled={playback.permissions?.memberPlaybackEnabled ?? null}
        canManage={playback.permissions?.canManage === true} onUpdate={playback.update} />
      <PermissionSetting title="Room chat" description="Disabling chat pauses new messages and edits. Deletion and moderation remain available."
        label="Enable room chat" enabled={chat.permissions?.chatEnabled ?? null}
        canManage={chat.permissions?.canManage === true} onUpdate={chat.update} />
      {chat.permissions?.canManage ? <DesktopRoomChatClearControls roomId={roomId} /> : null}
    </article>
  );
}
