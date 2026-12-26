import {
  readAdminRoom, readAdminRoomList, readAdminRoomSearch, readAdminRoomSuspensionInput,
} from '../../../../../../packages/contracts/admin-rooms';

export class AdminRoomsError extends Error {
  constructor(public readonly status: number) { super('Room administration request failed.'); }
}

async function request(path: string, signal: AbortSignal, body?: { suspended: boolean; reason: string }): Promise<unknown> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', abort, { once: true });
  const timeout = window.setTimeout(abort, 25_000);
  try {
    const response = await fetch(path, {
      method: body ? 'PUT' : 'GET', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
      ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new AdminRoomsError(response.status);
    return await response.json() as unknown;
  } catch (cause) {
    if (cause instanceof AdminRoomsError) throw cause;
    throw new AdminRoomsError(503);
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

export async function searchAdminRooms(query: string, signal: AbortSignal) {
  const search = readAdminRoomSearch(query);
  if (!search) throw new AdminRoomsError(400);
  const list = readAdminRoomList(await request(`/api/admin/rooms?${new URLSearchParams({ q: search })}`, signal));
  if (!list) throw new AdminRoomsError(502);
  return list;
}

export async function setAdminRoomSuspension(roomId: string, suspended: boolean, reason: string, signal: AbortSignal) {
  const input = readAdminRoomSuspensionInput({ suspended, reason });
  if (!input || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(roomId)) {
    throw new AdminRoomsError(400);
  }
  const room = readAdminRoom(await request(`/api/admin/rooms/${roomId}/suspension`, signal, input));
  if (!room || room.roomId !== roomId.toLowerCase() || room.suspended !== suspended) throw new AdminRoomsError(502);
  return room;
}
