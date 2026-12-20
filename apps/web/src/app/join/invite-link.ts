export function readInviteToken(value: string, origin: string): string | null {
  try {
    const link = new URL(value, origin);
    if (link.origin !== origin || link.username || link.password || link.pathname !== '/join' || link.search)
      return null;
    return /^#invite=([A-Za-z0-9_-]{43})$/.exec(link.hash)?.[1] ?? null;
  } catch {
    return null;
  }
}
