const SMALL_FILE_SAMPLE_BYTES = 512 * 1_024;
const EDGE_SAMPLE_BYTES = 128 * 1_024;

/** Hashes a bounded sample so clients can match local copies without uploading file content. */
export async function fingerprintLocalVideoFile(file: File): Promise<string> {
  if (!file.size) throw new Error('The selected file is empty.');

  const samples = file.size <= SMALL_FILE_SAMPLE_BYTES
    ? [await file.slice(0, file.size).arrayBuffer()]
    : await Promise.all([
        file.slice(0, EDGE_SAMPLE_BYTES).arrayBuffer(),
        file.slice(Math.floor((file.size - EDGE_SAMPLE_BYTES) / 2), Math.floor((file.size - EDGE_SAMPLE_BYTES) / 2) + EDGE_SAMPLE_BYTES).arrayBuffer(),
        file.slice(file.size - EDGE_SAMPLE_BYTES, file.size).arrayBuffer(),
      ]);

  const header = new TextEncoder().encode(`watchparty-local-video-v1:${file.size}:`);
  const byteLength = samples.reduce((total, sample) => total + sample.byteLength, header.byteLength);
  const material = new Uint8Array(byteLength);
  material.set(header);
  let offset = header.byteLength;
  for (const sample of samples) {
    material.set(new Uint8Array(sample), offset);
    offset += sample.byteLength;
  }

  const digest = await crypto.subtle.digest('SHA-256', material);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
