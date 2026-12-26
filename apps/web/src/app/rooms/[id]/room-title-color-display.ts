import { normalizeRoomTitleColor } from '../../../../../../packages/contracts/room-title-color';

function luminance(rgb: number[]): number {
  const linear = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

/** Keep the chosen hue visible against the room's dark surfaces. */
export function readableRoomTitleColor(value: string | null): string | undefined {
  const color = normalizeRoomTitleColor(value);
  if (!color) return undefined;
  const original = [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16));
  const surfaceLuminance = luminance([26, 26, 26]);
  for (let step = 0; step <= 100; step += 1) {
    const rgb = original.map((channel) => Math.round(channel + (255 - channel) * step / 100));
    if ((luminance(rgb) + 0.05) / (surfaceLuminance + 0.05) >= 4.5) {
      return `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
    }
  }
  return '#ffffff';
}
