import { NextRequest, NextResponse } from 'next/server';
import { channels, type VideoEntry } from '../../../../../../../packages/media-catalog/video-directory';

export const dynamic = 'force-dynamic';
let cached: { items: VideoEntry[]; expires: number } | null = null;
let loading: Promise<VideoEntry[]> | null = null;

async function catalog() {
  if (cached && cached.expires > Date.now()) return cached.items;
  if (!loading) {
    loading = channels(new AbortController().signal).then(items => {
      if (!items.length) throw new Error('Empty catalog');
      cached = { items, expires: Date.now() + 15 * 60_000 };
      return items;
    }).finally(() => { loading = null; });
  }
  try { return await loading; }
  catch (error) { if (cached) return cached.items; throw error; }
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const query = (params.get('q') ?? '').trim().toLowerCase().slice(0, 100);
  const category = (params.get('category') ?? '').slice(0, 80);
  const page = Math.max(1, Math.min(1000, Math.floor(Number(params.get('page')) || 1)));
  try {
    const all = await catalog();
    const categories = [...new Set(all.flatMap(item => item.categories?.length ? item.categories : [item.category]))].sort();
    const matches = all.filter(item => (!category || item.category === category || item.categories?.includes(category)) &&
      (!query || item.title.toLowerCase().includes(query)));
    return NextResponse.json({ items: matches.slice((page - 1) * 24, page * 24), categories, total: matches.length },
      { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Channel directory is unavailable.' }, { status: 503 });
  }
}
