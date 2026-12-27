import { randomUUID } from 'node:crypto';

// Run only on an authorized staging host. All accounts and rooms are disposable.
const web = new URL(process.env.WEB_ORIGIN);
const api = new URL(process.env.API_ORIGIN);
if (web.protocol !== 'https:' || api.protocol !== 'https:' || web.hostname !== api.hostname ||
    web.pathname !== '/' || api.pathname !== '/' || web.username || api.username ||
    web.search || api.search || web.hash || api.hash) {
  throw new Error('Set trusted HTTPS WEB_ORIGIN and API_ORIGIN on the same host.');
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const owner = { cookies: new Map() };
const member = { cookies: new Map() };
let roomId, sessionId;

function id(value) {
  if (typeof value !== 'string' || !uuid.test(value)) throw new Error('Invalid staging identifier.');
  return value;
}

function cookieHeader(actor, path) {
  return [...actor.cookies].filter(([, cookie]) =>
    path === cookie.path || path.startsWith(cookie.path.endsWith('/') ? cookie.path : cookie.path + '/'))
    .map(([name, cookie]) => name + '=' + cookie.value).join('; ');
}

async function request(actor, path, method = 'GET', body, expected = [200, 201, 204]) {
  const cookies = cookieHeader(actor, path);
  const response = await fetch(new URL(path, api), {
    method, redirect: 'error', signal: AbortSignal.timeout(60_000),
    headers: {
      Origin: web.origin,
      ...(cookies ? { Cookie: cookies } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';', 1)[0];
    const split = pair.indexOf('=');
    const cookiePath = cookie.split(';').map(part => part.trim()).find(part => /^path=/i.test(part))?.slice(5) || '/';
    if (split > 0) actor.cookies.set(pair.slice(0, split), { value: pair.slice(split + 1), path: cookiePath });
  }
  if (!expected.includes(response.status)) throw new Error(method + ' returned HTTP ' + response.status + '.');
  if (!response.ok || response.status === 204) return null;
  return response.json();
}

async function gatewayWhoami(actor, gatewayPath, expected) {
  const expectedPath = '/shared-browser/rooms/' + roomId + '/sessions/' + sessionId;
  assert(gatewayPath === expectedPath, 'Unexpected gateway path.');
  const path = gatewayPath + '/api/whoami';
  const response = await fetch(new URL(path, web), {
    redirect: 'error', signal: AbortSignal.timeout(60_000),
    headers: { Origin: web.origin, Cookie: cookieHeader(actor, path) },
  });
  await response.body?.cancel();
  assert(response.status === expected, 'Gateway identity returned HTTP ' + response.status + '.');
}

const sessionPath = () => '/rooms/' + roomId + '/shared-browser/session';
const controlPath = () => sessionPath() + '/' + sessionId + '/controller';
const joinPath = () => sessionPath() + '/' + sessionId + '/join-credential';
function assert(condition, message) { if (!condition) throw new Error(message); }

async function createGuest(actor) {
  const user = (await request(actor, '/auth/guest', 'POST')).user;
  assert(user?.isGuest === true, 'Disposable guest was not created.');
  actor.id = id(user.id);
}

async function cleanup() {
  if (roomId && owner.id) {
    try {
      const detail = (await request(owner, '/rooms/' + roomId)).room;
      const rooms = (await request(owner, '/rooms')).rooms;
      const allowed = new Set([owner.id, member.id].filter(Boolean));
      assert(detail.ownerId === owner.id && detail.members.every(m => allowed.has(m.userId)) &&
        rooms.length === 1 && rooms[0].id === roomId, 'Room cleanup guard failed.');
      const current = (await request(owner, sessionPath())).session;
      if (current) {
        assert(current.roomId === roomId, 'Session cleanup guard failed.');
        await request(owner, sessionPath() + '/' + id(current.id), 'DELETE');
      }
      if (member.id && detail.members.some(m => m.userId === member.id)) {
        await request(owner, '/rooms/' + roomId + '/members/' + member.id, 'DELETE');
      }
      const sole = (await request(owner, '/rooms/' + roomId)).room;
      assert(sole.ownerId === owner.id && sole.members.length === 1 && sole.members[0].userId === owner.id,
        'Sole-owner cleanup guard failed.');
      await request(owner, '/rooms/' + roomId, 'DELETE', { confirmation: 'DELETE' }, [200, 204, 404]);
      // Older staging APIs may lack room deletion. Only the sole-owner room can be cleared with the guest.
      const remaining = (await request(owner, '/rooms')).rooms;
      assert(remaining.length === 0 || (remaining.length === 1 && remaining[0].id === roomId),
        'Unexpected rooms remain after cleanup.');
    } catch {
      console.error('Disposable room cleanup failed for', roomId);
      process.exitCode = 1;
      return;
    }
  }
  for (const actor of [member, owner]) {
    if (!actor.id) continue;
    try {
      const rooms = (await request(actor, '/rooms')).rooms;
      assert(rooms.length === 0 || (actor === owner && rooms.length === 1 && rooms[0].id === roomId),
        'Guest cleanup guard failed.');
      await request(actor, '/auth/guest', 'DELETE', { accountId: actor.id });
    } catch {
      console.error('Disposable guest cleanup failed for', actor.id);
      process.exitCode = 1;
    }
  }
}

try {
  await createGuest(owner);
  await createGuest(member);
  const room = (await request(owner, '/rooms', 'POST', { name: 'Shared browser controller diagnostic' })).room;
  assert(room.ownerId === owner.id, 'Unexpected room owner.');
  roomId = id(room.id);
  const started = (await request(owner, sessionPath(), 'PUT', { requestId: randomUUID() })).session;
  assert(started.roomId === roomId && started.status === 'running', 'Browser did not start.');
  sessionId = id(started.id);
  await request(member, sessionPath(), 'GET', undefined, [404]);
  await request(member, joinPath(), 'POST', undefined, [404]);
  const invite = (await request(owner, '/rooms/' + roomId + '/invites', 'POST', {
    expiresInMinutes: 5, maxUses: 1, allowGuests: true,
  })).invite;
  const inviteUrl = new URL(invite.inviteUrl);
  const fragment = inviteUrl.hash.slice(1);
  const token = new URLSearchParams(fragment).get('invite') || fragment || inviteUrl.searchParams.get('token') || '';
  assert(/^[A-Za-z0-9_-]{12,43}$/.test(token), 'Invalid disposable invitation.');
  const joined = (await request(member, '/rooms/join', 'POST', { token })).room;
  assert(joined.id === roomId, 'Member joined an unexpected room.');
  const grant = await request(member, joinPath(), 'POST');
  await gatewayWhoami(member, grant.gatewayPath, 200);
  await request(member, controlPath(), 'PUT', {
    targetUserId: member.id, expectedRevision: started.revision,
  }, [403]);
  const assigned = (await request(owner, controlPath(), 'PUT', {
    targetUserId: member.id, expectedRevision: started.revision,
  })).session;
  assert(assigned.controllerUserId === member.id && assigned.revision > started.revision, 'Controller assignment failed.');
  const viewed = (await request(member, sessionPath())).session;
  assert(viewed.controllerUserId === member.id, 'Member did not see controller assignment.');
  const revoked = (await request(owner, controlPath(), 'PUT', {
    targetUserId: null, expectedRevision: assigned.revision,
  })).session;
  assert(revoked.controllerUserId === null, 'Controller revocation failed.');
  await request(owner, '/rooms/' + roomId + '/members/' + member.id, 'DELETE');
  await request(member, sessionPath(), 'GET', undefined, [404]);
  await request(member, joinPath(), 'POST', undefined, [404]);
  await gatewayWhoami(member, grant.gatewayPath, 404);
  console.log('Two-account membership, controller assignment and revocation passed.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await cleanup();
}
