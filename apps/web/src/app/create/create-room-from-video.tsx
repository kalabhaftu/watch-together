'use client';

import { useCreateRoomFromVideo } from './use-create-room-from-video';

export function CreateRoomFromVideo({ initialVideo, invalidQuery }: { initialVideo: string; invalidQuery: boolean }) {
  const form = useCreateRoomFromVideo(initialVideo, invalidQuery);

  return (
    <form className="room-create-form" noValidate onSubmit={(event) => void form.submit(event)}>
      <div className="form-field">
        <label htmlFor="create-room-name">Room name</label>
        <input id="create-room-name" value={form.name} onChange={(event) => form.setName(event.currentTarget.value)}
          maxLength={160} autoComplete="off" required disabled={form.loading} aria-invalid={!!form.errors.name}
          aria-describedby={form.errors.name ? 'create-room-name-error' : undefined} />
        {form.errors.name && <p className="form-message form-message-error" id="create-room-name-error" role="alert">{form.errors.name}</p>}
      </div>
      <div className="form-field">
        <label htmlFor="create-room-video">Video link</label>
        <input id="create-room-video" type="url" value={form.video} onChange={(event) => form.setVideo(event.currentTarget.value)}
          maxLength={2048} required disabled={form.loading} aria-invalid={!!form.errors.video}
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
      <p>The video will be added to the queue. Playback starts when you choose to play it.</p>
      <button className="button-primary" type="submit" disabled={form.loading}>{form.loading ? 'Creating…' : 'Create room'}</button>
      {form.message && <p className="form-message form-message-error" role="alert">{form.message}</p>}
    </form>
  );
}
