'use client';

import { useCreateRoomFromVideo } from './use-create-room-from-video';
import Link from 'next/link';
import { CreateRoomScheduleFields } from './create-room-schedule-fields';

export function CreateRoomFromVideo({ initialVideo, initialName, invalidQuery, scheduleInitially }: {
  initialVideo: string; initialName: string; invalidQuery: boolean; scheduleInitially: boolean;
}) {
  const form = useCreateRoomFromVideo(initialVideo, invalidQuery, scheduleInitially, initialName);

  return (
    <form className="room-create-form" noValidate onSubmit={(event) => void form.submit(event)}>
      {!form.createdRoomId && <>
      <div className="form-field">
        <label htmlFor="create-room-name">Room name</label>
        <input id="create-room-name" value={form.name} onChange={(event) => form.setName(event.currentTarget.value)}
          maxLength={160} autoComplete="off" required disabled={form.loading} aria-invalid={!!form.errors.name}
          aria-describedby={form.errors.name ? 'create-room-name-error' : undefined} />
        {form.errors.name && <p className="form-message form-message-error" id="create-room-name-error" role="alert">{form.errors.name}</p>}
      </div>
      <div className="form-field">
        <label htmlFor="create-room-video">Video link{form.schedule ? ' (optional)' : ''}</label>
        <input id="create-room-video" type="url" value={form.video} onChange={(event) => form.setVideo(event.currentTarget.value)}
          maxLength={2048} required={!form.schedule} disabled={form.loading} aria-invalid={!!form.errors.video}
          aria-describedby={form.errors.video ? 'create-room-video-error' : undefined} />
        {form.errors.video && <p className="form-message form-message-error" id="create-room-video-error" role="alert">{form.errors.video}</p>}
      </div>
      <div className="form-field">
        <label htmlFor="create-room-video-title">Video title (optional)</label>
        <input id="create-room-video-title" value={form.title} onChange={(event) => form.setTitle(event.currentTarget.value)}
          maxLength={240} disabled={form.loading} aria-invalid={!!form.errors.title}
          aria-describedby={form.errors.title ? 'create-room-video-title-error' : undefined} />
        {form.errors.title && <p className="form-message form-message-error" id="create-room-video-title-error" role="alert">{form.errors.title}</p>}
      </div>
      <p>Any video link is added to the queue. Playback starts when you choose to play it.</p>
      <label className="field-label">
        <input type="checkbox" checked={form.temporary} disabled={form.loading}
          onChange={(event) => form.setTemporary(event.currentTarget.checked)} />
        Temporary room
      </label>
      {form.temporary && <p className="fine-print">The room expires after 24 hours unless the owner makes it permanent. Later screenings will also be removed.</p>}
      </>}
      {form.createdRoomId && <p role="status">Your room was created. Complete the screening schedule or open the room.</p>}
      <CreateRoomScheduleFields enabled={form.schedule} setEnabled={form.setSchedule}
        title={form.screeningTitle} setTitle={form.setScreeningTitle} time={form.screeningTime}
        setTime={form.setScreeningTime} disabled={form.loading || !!form.pendingScreening || form.roomCreationUncertain}
        roomCreated={!!form.createdRoomId} error={form.errors.schedule ?? ''} />
      {form.pendingScreening ? (
        <button className="button-primary" type="button" disabled={form.loading} onClick={() => void form.checkSchedule()}>
          {form.loading ? 'Checking…' : 'Check schedule'}
        </button>
      ) : !form.roomCreationUncertain && (
        <button className="button-primary" type="submit" disabled={form.loading}>
          {form.loading ? 'Saving…' : form.createdRoomId ? 'Retry scheduling' : form.schedule ? 'Create room and schedule' : 'Create room'}
        </button>
      )}
      {form.createdRoomId && <Link className="button-secondary" href={`/rooms/${encodeURIComponent(form.createdRoomId)}`}>
        Open room
      </Link>}
      {form.roomCreationUncertain && <Link className="button-secondary" href="/rooms">Check your rooms</Link>}
      {form.message && <p className="form-message form-message-error" role="alert">{form.message}</p>}
    </form>
  );
}
