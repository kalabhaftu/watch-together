import { after, NextRequest, NextResponse } from 'next/server';
import { channels, type VideoEntry } from '../../../../../../../packages/media-catalog/video-directory';
import { iptvSnapshot } from '../../../../../../../packages/media-catalog/iptv-snapshot';
import { mergeChannelDirectories, orderChannelDiscovery } from '../../../../../../../packages/media-catalog/channel-discovery';

export const dynamic = 'force-dynamic';
let cached: { items: VideoEntry[]; expires: number } | null = null;
let loading: Promise<void> | null = null;
let retryAt = 0;
const savedCatalog = orderChannelDiscovery(iptvSnapshot);

async function refreshCatalog() {
  if (!loading) {
    loading = channels(new AbortController().signal, 180_000).then(items => {
      if (!items.length) throw new Error('Empty catalog');
      cached = { items: orderChannelDiscovery(mergeChannelDirectories(items, savedCatalog)), expires: Date.now() + 15 * 60_000 };
    }).catch(() => { retryAt = Date.now() + 2 * 60_000; })
      .finally(() => { loading = null; });
  }
  await loading;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const query = (params.get('q') ?? '').trim().toLowerCase().slice(0, 100);
  const category = (params.get('category') ?? '').slice(0, 80);
  const page = Math.max(1, Math.min(1000, Math.floor(Number(params.get('page')) || 1)));
  if ((!cached || cached.expires <= Date.now()) && Date.now() >= retryAt && !loading) {
    after(refreshCatalog);
  }
  const all = cached?.items ?? savedCatalog;
  const categories = [...new Set(all.flatMap(item => item.categories?.length ? item.categories : [item.category]))].sort();
  const matches = all.filter(item => (!category || item.category === category || item.categories?.includes(category)) &&
    (!query || item.title.toLowerCase().includes(query)));
  return NextResponse.json({ items: matches.slice((page - 1) * 24, page * 24), categories, total: matches.length,
    source: cached ? 'combined' : 'snapshot' },
    { headers: { 'Cache-Control': 'no-store' } });
}
