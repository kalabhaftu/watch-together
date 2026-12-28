// Only relay server-generated UUIDs. Never reflect arbitrary upstream headers.
export function attachUpstreamRequestId<T extends Response>(upstream: Response, response: T): T {
  const id = upstream.headers.get('x-request-id');
  if (id && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    response.headers.set('X-Request-Id', id);
  }
  return response;
}
