export type DesktopRoomInviteOptions = {
  expiresInMinutes: number;
  maxUses: number;
  allowGuests: boolean;
};

export function readDesktopRoomInviteOptions(form: HTMLFormElement): DesktopRoomInviteOptions | null {
  const fields = new FormData(form);
  const expiresInMinutes = Number(fields.get('expiresInMinutes'));
  const maxUses = Number(fields.get('maxUses'));
  if (
    !Number.isInteger(expiresInMinutes) || expiresInMinutes < 1 || expiresInMinutes > 10_080 ||
    !Number.isInteger(maxUses) || maxUses < 1 || maxUses > 50
  ) return null;
  return { expiresInMinutes, maxUses, allowGuests: fields.get('allowGuests') === 'on' };
}
