import type { Screening } from '../../../../../packages/contracts/scheduled-screenings';

function calendarDate(value: string): string {
  return new Date(value).toISOString().replace(/[-:]/gu, '').replace(/\.\d{3}Z$/u, 'Z');
}

function calendarText(value: string): string {
  return value.replace(/\\/gu, '\\\\').replace(/\r\n|\r|\n/gu, '\\n').replace(/[,;]/gu, '\\$&');
}

// iCalendar content lines are limited to 75 UTF-8 octets, including folding spaces.
function foldLine(value: string): string {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let line = '';
  let bytes = 0;
  for (const character of value) {
    const length = encoder.encode(character).length;
    if (bytes + length > 75) {
      lines.push(line);
      line = ' ';
      bytes = 1;
    }
    line += character;
    bytes += length;
  }
  lines.push(line);
  return lines.join('\r\n');
}

export function downloadScreeningCalendar(screening: Screening): void {
  if (screening.status !== 'scheduled') return;
  const calendar = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Watch//Room Screenings//EN',
    'BEGIN:VEVENT',
    `UID:${screening.id}@watch`,
    `DTSTAMP:${calendarDate(new Date().toISOString())}`,
    `DTSTART:${calendarDate(screening.startsAt)}`,
    `SUMMARY:${calendarText(screening.title)}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(foldLine).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([calendar], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `watch-screening-${screening.id}.ics`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
