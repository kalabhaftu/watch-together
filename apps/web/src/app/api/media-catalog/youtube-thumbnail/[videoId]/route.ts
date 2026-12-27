import { isYouTubeVideoId } from '../../../../../../../../packages/contracts/youtube-playback';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 256 * 1024;

export async function GET(_request: Request, context: { params: Promise<{ videoId: string }> }) {
  const { videoId } = await context.params;
  if (!isYouTubeVideoId(videoId)) return new Response(null, { status: 400 });

  try {
    const response = await fetch(`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`, {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok || !response.body || response.headers.get('content-type')?.split(';')[0] !== 'image/jpeg') {
      await response.body?.cancel();
      return new Response(null, { status: response.status === 404 ? 404 : 502 });
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return new Response(null, { status: 502 });
      }
      chunks.push(value);
    }
    const image = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { image.set(chunk, offset); offset += chunk.byteLength; }
    return new Response(image, { headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      'X-Content-Type-Options': 'nosniff',
    } });
  } catch {
    return new Response(null, { status: 502 });
  }
}
