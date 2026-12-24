const SPEED_TEST_BYTES = 512 * 1_024;
const RANDOM_CHUNK_BYTES = 65_536;

function createIncompressiblePayload(): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(SPEED_TEST_BYTES));
  for (let offset = 0; offset < bytes.byteLength; offset += RANDOM_CHUNK_BYTES) {
    const end = Math.min(bytes.byteLength, offset + RANDOM_CHUNK_BYTES);
    crypto.getRandomValues(bytes.subarray(offset, end));
  }
  return bytes;
}

// Random bytes keep the sample incompressible so the measured time reflects
// downloaded bytes rather than a compressed repeating pattern.
const payload = createIncompressiblePayload();

export const dynamic = 'force-dynamic';

export function GET() {
  return new Response(payload, {
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(payload.byteLength),
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
