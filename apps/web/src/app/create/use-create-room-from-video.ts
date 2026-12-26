'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { readCreateRoomRequest } from '../../../../../packages/contracts/room-create';
import { readExternalQueueSource } from '../../../../../packages/contracts/external-queue-source';
import { normalizeRoomName } from '../room-name';
import { RoomRequestError } from '../room-request';
import { createRoomWithVideo } from './create-room-client';

const ALLOW_LOCALHOST = process.env.NODE_ENV === 'development';

export function useCreateRoomFromVideo(initialVideo: string, invalidQuery: boolean) {
  const router = useRouter();
  const submitting = useRef(false);
  const [name, setName] = useState('');
  const [video, setVideo] = useState(initialVideo);
  const [title, setTitle] = useState('');
  const [errors, setErrors] = useState<{ name?: string; video?: string; title?: string }>(() =>
    invalidQuery || (initialVideo && !readExternalQueueSource({ sourceUrl: initialVideo }, ALLOW_LOCALHOST))
      ? { video: 'This video link is invalid. Enter a valid HTTPS video link.' } : {},
  );
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const normalizedName = normalizeRoomName(name);
    const sourceUrl = video.trim();
    const normalizedTitle = title.trim();
    const validUrl = readExternalQueueSource({ sourceUrl }, ALLOW_LOCALHOST);
    const validTitle = !normalizedTitle || !validUrl || !!readExternalQueueSource(
      { sourceUrl: validUrl.sourceUrl, title: normalizedTitle }, ALLOW_LOCALHOST,
    );
    const nextErrors = {
      ...(!normalizedName ? { name: 'Enter a room name of up to 80 characters.' } : {}),
      ...(!validUrl ? { video: 'Enter a valid HTTPS video link.' } : {}),
      ...(!validTitle ? { title: 'Enter a title of up to 120 characters.' } : {}),
    };
    setErrors(nextErrors);
    setMessage('');
    if (!normalizedName || !validUrl || !validTitle) return;
    const input = readCreateRoomRequest({
      name: normalizedName,
      initialSource: { sourceUrl: validUrl.sourceUrl, ...(normalizedTitle ? { title: normalizedTitle } : {}) },
    }, ALLOW_LOCALHOST);
    if (!input) {
      setMessage('Check the room information and try again.');
      return;
    }
    submitting.current = true;
    setLoading(true);
    try {
      const room = await createRoomWithVideo(input);
      router.push(`/rooms/${encodeURIComponent(room.id)}`);
    } catch (error) {
      const uncertain = error instanceof RoomRequestError && (error.status === 0 || error.status >= 500);
      setMessage(uncertain ? 'The request could not be confirmed. Check your rooms before trying again.'
        : error instanceof RoomRequestError ? error.message : 'Could not create the room. Try again.');
      submitting.current = false;
      setLoading(false);
    }
  }

  return { name, setName, video, setVideo, title, setTitle, errors, message, loading, submit };
}
