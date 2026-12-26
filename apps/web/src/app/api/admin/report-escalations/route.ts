import type { NextRequest } from 'next/server';
import { proxyAdminReportEscalations } from '../admin-report-escalations-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return proxyAdminReportEscalations(request);
}
