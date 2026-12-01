const PUBLIC_EMAIL_RESPONSE_FLOOR_MS = 250;

export async function normalizePublicEmailResponseTiming(startedAt: number): Promise<void> {
  const remaining = PUBLIC_EMAIL_RESPONSE_FLOOR_MS - (Date.now() - startedAt);
  if (remaining > 0) await new Promise<void>((resolve) => setTimeout(resolve, remaining));
}

export async function withPublicEmailResponseTiming<T>(startedAt: number, result: T): Promise<T> {
  await normalizePublicEmailResponseTiming(startedAt);
  return result;
}
