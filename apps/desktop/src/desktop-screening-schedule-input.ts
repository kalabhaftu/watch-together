import { readCreateScreeningRequest, type CreateScreeningRequest } from '../../../packages/contracts/scheduled-screenings';

const MAX_FUTURE_MS = 90 * 24 * 60 * 60 * 1_000;

function localDateTime(value: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

export function desktopScreeningScheduleInput(title: string, localTime: string): CreateScreeningRequest | null {
  const date = new Date(localTime);
  const now = Date.now();
  if (!Number.isFinite(date.getTime()) || localDateTime(date) !== localTime ||
    date.getTime() <= now || date.getTime() > now + MAX_FUTURE_MS) return null;
  return readCreateScreeningRequest({ title, startsAt: date.toISOString() });
}
