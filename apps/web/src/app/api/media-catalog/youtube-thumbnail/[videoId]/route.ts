import { isYouTubeVideoId } from '../../../../../../../../packages/contracts/youtube-playback';
import { readYouTubeThumbnail } from '../thumbnail-cache';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: Promise<{ videoId: string }> }) {
  const { videoId } = await context.params;
  if (!isYouTubeVideoId(videoId)) return new Response(null, { status: 400 });
  const image = await readYouTubeThumbnail(videoId);
  if (!image) return new Response(null, { status: 502 });
  return new Response(new Uint8Array(image), { headers: {
    'Content-Type': 'image/jpeg',
    'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    'X-Content-Type-Options': 'nosniff',
  } });
}
