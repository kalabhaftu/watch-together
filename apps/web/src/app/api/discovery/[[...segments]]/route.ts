import { NextRequest } from 'next/server';
import { proxyDiscoveryGet } from '../discovery-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ segments?: string[] }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { segments } = await context.params;
  return proxyDiscoveryGet(request, segments);
}
