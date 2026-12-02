import { NextRequest } from 'next/server';
import { proxyNotificationPush } from '../notification-push-proxy';
import { proxyNotifications } from '../notifications-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ segments?: string[] }> };

async function dispatch(request: NextRequest, context: RouteContext) {
  const { segments } = await context.params;
  if (segments?.[0] === 'push') return proxyNotificationPush(request, segments.slice(1));
  return proxyNotifications(request, segments);
}

export async function GET(request: NextRequest, context: RouteContext) { return dispatch(request, context); }
export async function POST(request: NextRequest, context: RouteContext) {
  return dispatch(request, context);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  return dispatch(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) { return dispatch(request, context); }
