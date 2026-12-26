import {
  readCreateScreeningRequest,
  type CreateScreeningRequest,
} from '../../../../../packages/contracts/scheduled-screenings';

const MAX_FUTURE_MS = 90 * 24 * 60 * 60 * 1_000;

function localMinute(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Interpret the browser's local wall time and reject nonexistent DST times. */
export function screeningScheduleInput(title: string, localTime: string): CreateScreeningRequest | null {
  const date = new Date(localTime);
  const now = Date.now();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(localTime) || !Number.isFinite(date.getTime()) ||
      localMinute(date) !== localTime || date.getTime() <= now || date.getTime() > now + MAX_FUTURE_MS) return null;
  return readCreateScreeningRequest({ title, startsAt: date.toISOString() });
}
