import { inflateSync } from 'node:zlib';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_PNG_CHUNKS = 4_096;

export class StaticPngError extends Error {
  constructor() {
    super('STATIC_PNG_INVALID');
  }
}

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  return crc >>> 0;
});

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function validBitDepth(colorType: number, bitDepth: number): boolean {
  if (colorType === 0) return [1, 2, 4, 8, 16].includes(bitDepth);
  if (colorType === 2 || colorType === 4 || colorType === 6) return bitDepth === 8 || bitDepth === 16;
  if (colorType === 3) return [1, 2, 4, 8].includes(bitDepth);
  return false;
}

function validateImageData(parts: Buffer[], width: number, height: number, colorType: number, bitDepth: number, interlace: number): void {
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[colorType];
  if (!channels) throw new StaticPngError();
  const passes = interlace === 0 ? [[0, 0, 1, 1]] : [
    [0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4],
    [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2],
  ];
  const rows: { count: number; bytes: number }[] = [];
  let expected = 0;
  for (const [x, y, dx, dy] of passes) {
    if (x === undefined || y === undefined || dx === undefined || dy === undefined) throw new StaticPngError();
    const columns = Math.max(0, Math.ceil((width - x) / dx));
    const count = Math.max(0, Math.ceil((height - y) / dy));
    if (!columns || !count) continue;
    const bytes = 1 + Math.ceil(columns * channels * bitDepth / 8);
    rows.push({ count, bytes });
    expected += count * bytes;
  }
  let decoded: Buffer;
  try { decoded = inflateSync(Buffer.concat(parts), { maxOutputLength: expected }); }
  catch { throw new StaticPngError(); }
  if (decoded.length !== expected) throw new StaticPngError();
  let offset = 0;
  for (const row of rows) {
    for (let index = 0; index < row.count; index += 1) {
      if ((decoded[offset] ?? 255) > 4) throw new StaticPngError();
      offset += row.bytes;
    }
  }
}

export function validateStaticPng(bytes: Buffer, limits: { maxBytes: number; maxDimension: number }): { width: number; height: number } {
  if (bytes.byteLength > limits.maxBytes || bytes.byteLength < 57 ||
    !bytes.subarray(0, PNG_SIGNATURE.byteLength).equals(PNG_SIGNATURE)) {
    throw new StaticPngError();
  }

  let offset = PNG_SIGNATURE.byteLength;
  let chunkCount = 0;
  let sawHeader = false;
  let sawPalette = false;
  let sawImageData = false;
  let imageDataEnded = false;
  let sawEnd = false;
  let colorType = -1;
  let bitDepth = -1;
  let width = 0;
  let height = 0;
  let interlace = 0;
  const imageData: Buffer[] = [];
  const ancillaryChunks = new Set<string>();

  while (offset < bytes.byteLength) {
    chunkCount += 1;
    if (chunkCount > MAX_PNG_CHUNKS || offset + 12 > bytes.byteLength) throw new StaticPngError();
    const dataLength = bytes.readUInt32BE(offset);
    const typeStart = offset + 4;
    const dataStart = offset + 8;
    const chunkEnd = dataStart + dataLength + 4;
    if (!Number.isSafeInteger(chunkEnd) || chunkEnd > bytes.byteLength) throw new StaticPngError();

    const typeBytes = bytes.subarray(typeStart, typeStart + 4);
    const type = typeBytes.toString('ascii');
    if (!/^[A-Za-z]{4}$/.test(type) || type[2] !== type[2]?.toUpperCase()) throw new StaticPngError();
    const expectedCrc = bytes.readUInt32BE(dataStart + dataLength);
    if (crc32(bytes.subarray(typeStart, dataStart + dataLength)) !== expectedCrc) throw new StaticPngError();

    if (!sawHeader) {
      if (type !== 'IHDR' || dataLength !== 13) throw new StaticPngError();
      width = bytes.readUInt32BE(dataStart);
      height = bytes.readUInt32BE(dataStart + 4);
      bitDepth = bytes[dataStart + 8] ?? -1;
      colorType = bytes[dataStart + 9] ?? -1;
      const compression = bytes[dataStart + 10] ?? -1;
      const filter = bytes[dataStart + 11] ?? -1;
      interlace = bytes[dataStart + 12] ?? -1;
      if (width < 1 || width > limits.maxDimension || height < 1 || height > limits.maxDimension ||
        !validBitDepth(colorType, bitDepth) || compression !== 0 || filter !== 0 || (interlace !== 0 && interlace !== 1)) {
        throw new StaticPngError();
      }
      sawHeader = true;
    } else if (type === 'IHDR') {
      throw new StaticPngError();
    } else if (type === 'PLTE') {
      if (sawPalette || sawImageData || dataLength < 3 || dataLength > 768 || dataLength % 3 !== 0 || colorType === 0 || colorType === 4) {
        throw new StaticPngError();
      }
      if (colorType === 3 && dataLength / 3 > 2 ** bitDepth) throw new StaticPngError();
      sawPalette = true;
    } else if (type === 'IDAT') {
      if (imageDataEnded || (colorType === 3 && !sawPalette)) throw new StaticPngError();
      sawImageData = true;
      imageData.push(bytes.subarray(dataStart, dataStart + dataLength));
    } else if (type === 'IEND') {
      if (dataLength !== 0 || !sawImageData) throw new StaticPngError();
      sawEnd = true;
      offset = chunkEnd;
      if (offset !== bytes.byteLength) throw new StaticPngError();
      break;
    } else if (type === 'sRGB') {
      if (sawImageData || ancillaryChunks.has(type) || dataLength !== 1 || (bytes[dataStart] ?? 255) > 3) {
        throw new StaticPngError();
      }
      ancillaryChunks.add(type);
    } else if (type === 'gAMA') {
      if (sawImageData || ancillaryChunks.has(type) || dataLength !== 4 || bytes.readUInt32BE(dataStart) === 0) {
        throw new StaticPngError();
      }
      ancillaryChunks.add(type);
    } else if (type === 'cHRM') {
      if (sawImageData || ancillaryChunks.has(type) || dataLength !== 32) throw new StaticPngError();
      ancillaryChunks.add(type);
    } else if (type === 'pHYs') {
      if (sawImageData || ancillaryChunks.has(type) || dataLength !== 9 || (bytes[dataStart + 8] ?? 255) > 1) {
        throw new StaticPngError();
      }
      ancillaryChunks.add(type);
    } else {
      throw new StaticPngError();
    }

    if (type !== 'IDAT' && sawImageData) imageDataEnded = true;
    offset = chunkEnd;
  }

  if (!sawHeader || !sawImageData || !sawEnd) throw new StaticPngError();
  validateImageData(imageData, width, height, colorType, bitDepth, interlace);
  return { width, height };
}
