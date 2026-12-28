import type { NextRequest } from 'next/server';
import { proxyAdminOverview } from '../../admin-overview-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return proxyAdminOverview(request, 2);
}
