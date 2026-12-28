import { NextRequest } from 'next/server';
import { getSharedBrowserCloudProfiles } from '../../../shared-browser-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { roomId } = await context.params;
  return getSharedBrowserCloudProfiles(request, roomId);
}
