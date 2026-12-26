import { useRef, useState, type FormEvent } from 'react';
import { catalogRoomName } from '../../../packages/contracts/discovery';
import { readCreateRoomRequest } from '../../../packages/contracts/room-create';
import { readExternalQueueSource } from '../../../packages/contracts/external-queue-source';
import type { CreateScreeningRequest } from '../../../packages/contracts/scheduled-screenings';
import { ALLOW_LOCAL_VIDEO, createDesktopRoom, isUncertainRoomCreation, roomCreationError } from './desktop-room-create-client';
import { createDesktopRoomScreening, listDesktopRoomScreenings } from './desktop-room-screenings-client';
import { desktopScreeningScheduleInput } from './desktop-screening-schedule-input';

export function useDesktopCreateRoomFromVideo({ initialName, onOpenRoom, onRefreshRooms, onBusyChange }: {
  initialName?: string | null;
  onOpenRoom(roomId: string): void;
  onRefreshRooms(): void;
  onBusyChange(busy: boolean): void;
}) {
  const [name, setName] = useState(() => initialName ? catalogRoomName(initialName) : '');
  const [video, setVideo] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [schedule, setSchedule] = useState(false);
  const [screeningTitle, setScreeningTitle] = useState('');
  const [screeningTime, setScreeningTime] = useState('');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [pendingScreening, setPendingScreening] = useState<CreateScreeningRequest | null>(null);
  const [uncertainRoom, setUncertainRoom] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);

  function start() {
    inFlight.current = true;
    setBusy(true);
    onBusyChange(true);
    setMessage('');
    setFailed(false);
  }

  function finish() {
    inFlight.current = false;
    setBusy(false);
    onBusyChange(false);
  }

  function open(id: string) {
    setCompleted(true);
    setPendingScreening(null);
    onOpenRoom(id);
  }

  async function scheduleRoom(id: string, input: CreateScreeningRequest) {
    try {
      await createDesktopRoomScreening(id, input);
      open(id);
    } catch (error) {
      setFailed(true);
      if (isUncertainRoomCreation(error)) {
        setPendingScreening(input);
        setMessage('The room was created, but the screening could not be confirmed. Check the schedule before retrying.');
      } else {
        setMessage(`The room was created. ${roomCreationError(error)} You can retry scheduling or open the room.`);
      }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || uncertainRoom || pendingScreening || completed) return;
    const url = video.trim();
    const title = videoTitle.trim();
    const source = url ? readExternalQueueSource({ sourceUrl: url, ...(title ? { title } : {}) }, ALLOW_LOCAL_VIDEO) : null;
    const request = readCreateRoomRequest({ name, ...(source ? { initialSource: source } : {}) }, ALLOW_LOCAL_VIDEO);
    const screening = schedule ? desktopScreeningScheduleInput(screeningTitle, screeningTime) : null;
    setFailed(false);
    setMessage('');
    if (!roomId && (!request || (url && !source) || (title && !url))) {
      setFailed(true);
      setMessage('Enter a room name of up to 80 characters and a valid HTTPS video link and title if provided.');
      return;
    }
    if (schedule && !screening) {
      setFailed(true);
      setMessage('Enter a screening title and a future local time within 90 days.');
      return;
    }

    start();
    let createdId = roomId;
    try {
      if (!createdId && request) {
        const room = await createDesktopRoom(request);
        createdId = room.id;
        setRoomId(room.id);
        onRefreshRooms();
      }
      if (!createdId) return;
      if (screening) await scheduleRoom(createdId, screening);
      else open(createdId);
    } catch (error) {
      setFailed(true);
      if (!createdId && isUncertainRoomCreation(error)) {
        setUncertainRoom(true);
        setMessage('Room creation could not be confirmed. Check your rooms before starting another request.');
        onRefreshRooms();
      } else setMessage(roomCreationError(error));
    } finally {
      finish();
    }
  }

  async function checkSchedule() {
    if (!roomId || !pendingScreening || inFlight.current) return;
    start();
    try {
      const screenings = await listDesktopRoomScreenings(roomId);
      if (screenings.some((item) => item.status === 'scheduled' && item.title === pendingScreening.title &&
        item.startsAt === pendingScreening.startsAt)) {
        open(roomId);
      } else {
        setPendingScreening(null);
        setMessage('No matching screening was found. You can retry. The original request may still be processing, so check the room schedule if needed.');
      }
    } catch {
      setFailed(true);
      setMessage('The schedule could not be checked. Try checking again or open the room.');
    } finally {
      finish();
    }
  }

  function acknowledgeRoomList() {
    if (inFlight.current) return;
    setUncertainRoom(false);
    setFailed(false);
    setMessage('You can start another request after checking your rooms.');
  }

  return {
    name, setName, video, setVideo, videoTitle, setVideoTitle, schedule, setSchedule,
    screeningTitle, setScreeningTitle, screeningTime, setScreeningTime, roomId,
    pendingScreening, uncertainRoom, completed, busy, message, failed, submit, checkSchedule, acknowledgeRoomList,
    openRoom: () => { if (roomId && !inFlight.current) open(roomId); },
  };
}
