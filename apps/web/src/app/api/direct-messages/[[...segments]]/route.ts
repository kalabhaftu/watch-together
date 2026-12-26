import type { NextRequest } from 'next/server';
import { proxyDirectMessagesRequest } from './direct-message-proxy';
import type { RouteContext } from './direct-message-proxy-input';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest, context: RouteContext) {
  return proxyDirectMessagesRequest(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return proxyDirectMessagesRequest(request, context);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  return proxyDirectMessagesRequest(request, context);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  return proxyDirectMessagesRequest(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return proxyDirectMessagesRequest(request, context);
}
