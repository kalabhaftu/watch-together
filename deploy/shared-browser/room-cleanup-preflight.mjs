// A missing route returns 404. The authenticated deletion route challenges an
// anonymous request before it validates the room or performs any deletion.
export async function requireRoomDeletionRoute(api, web) {
  let response;
  try {
    response = await fetch(new URL('/rooms/00000000-0000-4000-8000-000000000000', api), {
      method: 'DELETE', redirect: 'error', signal: AbortSignal.timeout(20_000),
      headers: { Origin: web.origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
  } catch {
    throw new Error('Cannot verify the staging room cleanup route. No diagnostic resources were created.');
  }
  await response.body?.cancel();
  if (response.status !== 401) {
    throw new Error('Staging room deletion must be available before creating diagnostic resources (HTTP ' + response.status + ').');
  }
}
