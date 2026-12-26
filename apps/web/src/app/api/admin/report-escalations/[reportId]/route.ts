import type { NextRequest } from 'next/server';
import { proxyAdminReportEscalations } from '../../admin-report-escalations-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ reportId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { reportId } = await context.params;
  return proxyAdminReportEscalations(request, reportId);
}
