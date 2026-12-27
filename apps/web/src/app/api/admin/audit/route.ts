import type { NextRequest } from 'next/server';
import { proxyAdminAudit } from './admin-audit-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return proxyAdminAudit(request);
}
