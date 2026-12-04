export type MediaByteRange = { start: number; end: number };
export type MediaRangeResult = { kind: 'full' } | { kind: 'partial'; range: MediaByteRange } | { kind: 'invalid' };

export function parseMediaRange(header: string | undefined, sizeBytes: number): MediaRangeResult {
  if (header === undefined) return { kind: 'full' };
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1) return { kind: 'invalid' };
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match) return { kind: 'invalid' };

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return { kind: 'invalid' };
  if (!rawStart) {
    const suffixLength = Number(rawEnd);
    if (!Number.isSafeInteger(suffixLength) || suffixLength < 1) return { kind: 'invalid' };
    return {
      kind: 'partial',
      range: { start: Math.max(0, sizeBytes - suffixLength), end: sizeBytes - 1 },
    };
  }

  const start = Number(rawStart);
  const requestedEnd = rawEnd ? Number(rawEnd) : sizeBytes - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(requestedEnd) || start < 0 || start >= sizeBytes || requestedEnd < start) {
    return { kind: 'invalid' };
  }
  return { kind: 'partial', range: { start, end: Math.min(requestedEnd, sizeBytes - 1) } };
}
