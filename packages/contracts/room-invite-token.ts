// New invitations contain 72 random bits and are protected by redemption rate limits.
// Existing 128-bit and 256-bit links remain valid.
export function isRoomInviteToken(value: unknown): value is string {
  return typeof value === 'string' && (
    /^[A-Za-z0-9_-]{12}$/.test(value) || /^[A-Za-z0-9_-]{21}[AQgw]$/.test(value) || /^[A-Za-z0-9_-]{43}$/.test(value)
  );
}
