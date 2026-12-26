import type { NextRequest } from 'next/server';
import { proxyAdminUsers } from './admin-users-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return proxyAdminUsers(request);
}
