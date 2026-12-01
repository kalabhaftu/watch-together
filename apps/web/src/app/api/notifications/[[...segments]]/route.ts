import { NextRequest } from 'next/server';
import { proxyNotifications } from '../notifications-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ segments?: string[] }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { segments } = await context.params;
  return proxyNotifications(request, segments);
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { segments } = await context.params;
  return proxyNotifications(request, segments);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { segments } = await context.params;
  return proxyNotifications(request, segments);
}
