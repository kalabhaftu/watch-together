import {
  isRoomInvitationDeclined,
  isValidRoomInvitationId,
  readAcceptedRoomInvitation,
  readCreatedRoomInvitation,
  readRoomInvitationList,
  type CreatedRoomInvitation,
  type RoomInvitation,
} from './room-invitations-contract';
import type { RoomSummary } from '../room-contracts';
import { ROOM_PASSWORD_INVALID_CODE } from './room-password-policy';

export class RoomInvitationRequestError extends Error {
  readonly code: 'ROOM_PASSWORD_INVALID' | null;

  constructor(message: string, readonly status: number, code: 'ROOM_PASSWORD_INVALID' | null = null) {
    super(message);
    this.name = 'RoomInvitationRequestError';
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function request(path: string, method: 'GET' | 'POST', body?: Record<string, string>): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body ? { accept: 'application/json', 'Content-Type': 'application/json' } : { accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new RoomInvitationRequestError('The room invitations service could not be reached. Try again shortly.', 0);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) throw new RoomInvitationRequestError('The room invitations service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    const code = isRecord(payload) && payload.code === ROOM_PASSWORD_INVALID_CODE ? ROOM_PASSWORD_INVALID_CODE : null;
    const message = isRecord(payload) && typeof payload.message === 'string' && payload.message.length > 0 && payload.message.length <= 240
      ? payload.message
      : response.status === 401
        ? 'Sign in to manage room invitations.'
        : response.status === 429
          ? 'Too many invitation changes. Try again shortly.'
          : 'The room invitations service is temporarily unavailable.';
    throw new RoomInvitationRequestError(message, response.status, code);
  }
  return payload;
}

export async function loadRoomInvitations(): Promise<RoomInvitation[]> {
  const payload = await request('/api/room-invitations', 'GET');
  const invitations = readRoomInvitationList(payload);
  if (!invitations) throw new RoomInvitationRequestError('The room invitations service returned an unexpected response.', 502);
  return invitations;
}

export async function sendRoomInvitation(roomId: string, recipientId: string): Promise<CreatedRoomInvitation> {
  if (!isRoomInvitationId(roomId) || !isRoomInvitationId(recipientId)) {
    throw new RoomInvitationRequestError('Choose a valid friend to invite.', 400);
  }
  const payload = await request('/api/room-invitations', 'POST', { roomId, recipientId });
  const invitation = readCreatedRoomInvitation(payload);
  if (!invitation || invitation.roomId !== roomId || invitation.recipientId !== recipientId) {
    throw new RoomInvitationRequestError('The room invitations service returned an unexpected response.', 502);
  }
  return invitation;
}

export async function acceptRoomInvitation(id: string, password?: string): Promise<RoomSummary> {
  if (!isRoomInvitationId(id)) throw new RoomInvitationRequestError('This room invitation is invalid.', 400);
  const payload = await request(
    `/api/room-invitations/${encodeURIComponent(id)}/accept`,
    'POST',
    password === undefined ? undefined : { password },
  );
  const room = readAcceptedRoomInvitation(payload);
  if (!room) throw new RoomInvitationRequestError('The room invitations service returned an unexpected response.', 502);
  return room;
}

export async function declineRoomInvitation(id: string): Promise<void> {
  if (!isRoomInvitationId(id)) throw new RoomInvitationRequestError('This room invitation is invalid.', 400);
  const payload = await request(`/api/room-invitations/${encodeURIComponent(id)}/decline`, 'POST');
  if (!isRoomInvitationDeclined(payload)) {
    throw new RoomInvitationRequestError('The room invitations service returned an unexpected response.', 502);
  }
}

function isRoomInvitationId(value: string): boolean {
  return isValidRoomInvitationId(value);
}
