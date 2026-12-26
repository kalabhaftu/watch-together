import type { NextRequest } from 'next/server';
import { proxyAdminBrowserSessions } from './admin-browser-sessions-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return proxyAdminBrowserSessions(request);
}
