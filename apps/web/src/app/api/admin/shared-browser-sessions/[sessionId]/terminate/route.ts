import type { NextRequest } from 'next/server';
import { proxyAdminBrowserSessions } from '../../admin-browser-sessions-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ sessionId: string }> };

export async function POST(request: NextRequest, context: Context) {
  const { sessionId } = await context.params;
  return proxyAdminBrowserSessions(request, sessionId);
}
