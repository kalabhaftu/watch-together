import { useEffect } from 'react';
import { DesktopCreateRoomScheduleFields } from './DesktopCreateRoomScheduleFields';
import { useDesktopCreateRoomFromVideo } from './useDesktopCreateRoomFromVideo';

export function DesktopCreateRoomForm({ disabled, initialName, onInitialNameUsed, onOpenRoom, onRefreshRooms, onBusyChange }: {
  disabled: boolean;
  initialName?: string | null;
  onInitialNameUsed?(): void;
  onOpenRoom(roomId: string): void;
  onRefreshRooms(): void;
  onBusyChange(busy: boolean): void;
}) {
  const form = useDesktopCreateRoomFromVideo({ initialName, onOpenRoom, onRefreshRooms, onBusyChange });
  useEffect(() => {
    if (initialName) onInitialNameUsed?.();
  }, [initialName, onInitialNameUsed]);
  const locked = disabled || form.busy || form.uncertainRoom || !!form.pendingScreening || form.completed;
  return (
    <form className="room-form" onSubmit={(event) => void form.submit(event)} noValidate>
      {!form.roomId && <>
        <label className="field-label" htmlFor="new-room-name">Room name</label>
        <input id="new-room-name" maxLength={160} required placeholder="Friday film night" value={form.name}
          onChange={(event) => form.setName(Array.from(event.currentTarget.value).slice(0, 80).join(''))} disabled={locked} />
        <label className="field-label" htmlFor="desktop-create-room-video">Video link (optional)</label>
        <input id="desktop-create-room-video" type="url" maxLength={2048} value={form.video}
          onChange={(event) => form.setVideo(event.currentTarget.value)} disabled={locked} />
        <label className="field-label" htmlFor="desktop-create-room-video-title">Video title (optional)</label>
        <input id="desktop-create-room-video-title" maxLength={240} value={form.videoTitle}
          onChange={(event) => form.setVideoTitle(event.currentTarget.value)} disabled={locked} />
        <p className="field-hint">A video link is added to the queue. Playback starts when you choose to play it.</p>
      </>}
      {form.roomId && <p role="status">Your room was created. Complete the screening schedule or open the room.</p>}
      {!form.completed && <DesktopCreateRoomScheduleFields enabled={form.schedule} onEnabledChange={form.setSchedule}
        title={form.screeningTitle} onTitleChange={form.setScreeningTitle} time={form.screeningTime}
        onTimeChange={form.setScreeningTime} disabled={locked} roomCreated={!!form.roomId} />}
      {form.pendingScreening ? (
        <button className="primary-button full-width" type="button" disabled={disabled || form.busy}
          onClick={() => void form.checkSchedule()}>{form.busy ? 'Checking…' : 'Check schedule'}</button>
      ) : form.uncertainRoom ? (
        <>
          <button className="secondary-button" type="button" onClick={onRefreshRooms} disabled={disabled || form.busy}>Refresh your rooms</button>
          <button className="text-button" type="button" onClick={form.acknowledgeRoomList} disabled={disabled || form.busy}>
            I checked the room list, start again
          </button>
        </>
      ) : !form.completed && (
        <button className="primary-button full-width" type="submit" disabled={disabled || form.busy}>
          {form.busy ? 'Saving…' : form.roomId ? 'Retry scheduling' : form.schedule ? 'Create room and schedule' : 'Create room'}
        </button>
      )}
      {form.roomId && <button className="secondary-button" type="button" disabled={disabled || form.busy}
        onClick={form.openRoom}>Open room</button>}
      {form.message && <p className={form.failed ? 'room-settings-feedback room-settings-feedback-error' : 'room-settings-feedback'}
        role={form.failed ? 'alert' : 'status'}>{form.message}</p>}
    </form>
  );
}
