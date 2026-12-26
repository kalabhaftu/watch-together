/** Next can wrap an empty write request in a stream. Reject bytes, not the stream itself. */
export async function hasNonEmptyBodyStream(request: Request): Promise<boolean> {
  if (!request.body) return false;
  const reader = request.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return false;
      if (value.byteLength > 0) {
        await reader.cancel().catch(() => undefined);
        return true;
      }
    }
  } catch {
    return true;
  } finally {
    reader.releaseLock();
  }
}

export async function hasUnexpectedBody(request: Request): Promise<boolean> {
  return request.headers.has('content-type') || await hasNonEmptyBodyStream(request);
}
