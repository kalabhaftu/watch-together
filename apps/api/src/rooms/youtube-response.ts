/** Release the connection when a provider response will not be read. */
export async function discardYouTubeResponse(response: Response): Promise<void> {
  await response.body?.cancel().catch(() => undefined);
}

/** Read a bounded UTF-8 JSON object, including when Content-Length is absent. */
export async function readYouTubeResponse(response: Response, maximumBytes: number): Promise<Record<string, unknown> | null> {
  const declaredLength = response.headers.get('content-length');
  if (declaredLength && Number(declaredLength) > maximumBytes) {
    await discardYouTubeResponse(response);
    return null;
  }
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maximumBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
}
