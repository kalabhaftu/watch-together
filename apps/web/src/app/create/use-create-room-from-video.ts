'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { readCreateRoomRequest } from '../../../../../packages/contracts/room-create';
import { readExternalQueueSource } from '../../../../../packages/contracts/external-queue-source';
import type { CreateScreeningRequest } from '../../../../../packages/contracts/scheduled-screenings';
import { normalizeRoomName } from '../room-name';
import { RoomRequestError } from '../room-request';
import { createRoomScreening, loadRoomScreenings } from '../rooms/scheduled-screenings-client';
import { createRoom } from './create-room-client';
import { screeningScheduleInput } from './screening-schedule-input';

const ALLOW_LOCALHOST = process.env.NODE_ENV === 'development';

function uncertainRequest(error: unknown): boolean {
  return !(error instanceof RoomRequestError) || error.status === 0 || error.status === 408 ||
    error.status === 425 || error.status >= 500;
}

export function useCreateRoomFromVideo(initialVideo: string, invalidQuery: boolean, scheduleInitially = false, initialName = '') {
  const router = useRouter();
  const submitting = useRef(false);
  const finished = useRef(false);
  const [name, setName] = useState(initialName);
  const [video, setVideo] = useState(initialVideo);
  const [title, setTitle] = useState('');
  const [schedule, setSchedule] = useState(scheduleInitially);
  const [temporary, setTemporary] = useState(false);
  const [screeningTitle, setScreeningTitle] = useState('');
  const [screeningTime, setScreeningTime] = useState('');
  const [createdRoomId, setCreatedRoomId] = useState<string | null>(null);
  const [pendingScreening, setPendingScreening] = useState<CreateScreeningRequest | null>(null);
  const [roomCreationUncertain, setRoomCreationUncertain] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; video?: string; title?: string; schedule?: string }>(() =>
    invalidQuery || (initialVideo && !readExternalQueueSource({ sourceUrl: initialVideo }, ALLOW_LOCALHOST))
      ? { video: 'This video link is invalid. Enter a valid HTTPS video link.' } : {},
  );
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  function openSchedule(roomId: string) {
    finished.current = true;
    router.push(`/rooms/${encodeURIComponent(roomId)}/screenings`);
  }

  async function scheduleRoom(roomId: string, input: CreateScreeningRequest) {
    try {
      await createRoomScreening(roomId, input);
      openSchedule(roomId);
    } catch (error) {
      if (uncertainRequest(error)) {
        setPendingScreening(input);
        setMessage('The room was created, but the screening could not be confirmed. Check the schedule before retrying.');
      } else {
        setMessage(error instanceof RoomRequestError ? error.message : 'Could not schedule the screening.');
      }
    }
  }

  async function checkSchedule() {
    if (!createdRoomId || !pendingScreening || submitting.current) return;
    submitting.current = true;
    setLoading(true);
    try {
      const screenings = await loadRoomScreenings(createdRoomId);
      if (screenings.some((item) => item.status === 'scheduled' && item.title === pendingScreening.title &&
          item.startsAt === pendingScreening.startsAt)) {
        openSchedule(createdRoomId);
        return;
      }
      setPendingScreening(null);
      setMessage('No matching screening was found. You can retry. Check the room schedule if the original request is still processing.');
    } catch {
      setMessage('The schedule could not be checked. Try checking again or open the room.');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || finished.current || roomCreationUncertain || pendingScreening) return;
    const normalizedName = normalizeRoomName(name);
    const sourceUrl = video.trim();
    const normalizedTitle = title.trim();
    const validUrl = sourceUrl ? readExternalQueueSource({ sourceUrl }, ALLOW_LOCALHOST) : null;
    const validTitle = !normalizedTitle || !validUrl || !!readExternalQueueSource(
      { sourceUrl: validUrl.sourceUrl, title: normalizedTitle }, ALLOW_LOCALHOST,
    );
    const screening = schedule ? screeningScheduleInput(screeningTitle, screeningTime) : null;
    const nextErrors = {
      ...(!createdRoomId && !normalizedName ? { name: 'Enter a room name of up to 80 characters.' } : {}),
      ...(!createdRoomId && ((!sourceUrl && !schedule) || (sourceUrl && !validUrl))
        ? { video: 'Enter a valid HTTPS video link.' } : {}),
      ...(!createdRoomId && normalizedTitle && !validUrl ? { title: 'Add a video link before entering a title.' } : {}),
      ...(!createdRoomId && !validTitle ? { title: 'Enter a title of up to 120 characters.' } : {}),
      ...(schedule && !screening ? { schedule: 'Enter a screening title and a future local time within 90 days.' } : {}),
    };
    setErrors(nextErrors);
    setMessage('');
    if (Object.keys(nextErrors).length || (schedule && !screening)) return;

    submitting.current = true;
    setLoading(true);
    let roomId = createdRoomId;
    try {
      if (!roomId) {
        const input = readCreateRoomRequest({
          name: normalizedName,
          ...(temporary ? { temporary: true } : {}),
          ...(validUrl ? { initialSource: { sourceUrl: validUrl.sourceUrl, ...(normalizedTitle ? { title: normalizedTitle } : {}) } } : {}),
        }, ALLOW_LOCALHOST);
        if (!input) throw new RoomRequestError('Check the room information and try again.', 400);
        const room = await createRoom(input);
        roomId = room.id;
        setCreatedRoomId(roomId);
      }
      if (screening) await scheduleRoom(roomId, screening);
      else {
        finished.current = true;
        router.push(`/rooms/${encodeURIComponent(roomId)}`);
      }
    } catch (error) {
      if (!roomId && uncertainRequest(error)) {
        setRoomCreationUncertain(true);
        setMessage('Room creation could not be confirmed. Check your rooms before creating another.');
      } else {
        setMessage(error instanceof RoomRequestError ? error.message : 'Could not create the room. Try again.');
      }
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return {
    name, setName, video, setVideo, title, setTitle, schedule, setSchedule, temporary, setTemporary,
    screeningTitle, setScreeningTitle, screeningTime, setScreeningTime, createdRoomId,
    pendingScreening, roomCreationUncertain, checkSchedule, errors, message, loading, submit,
  };
}
