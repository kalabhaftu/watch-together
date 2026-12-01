const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/u;

export function isValidDesktopRoomName(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value === value.trim() &&
    Array.from(value).length <= 80 && new TextEncoder().encode(value).byteLength <= 320 &&
    !CONTROL_CHARACTERS.test(value);
}

export function normalizeDesktopRoomName(value: string): string | null {
  const name = value.trim();
  return isValidDesktopRoomName(name) ? name : null;
}
