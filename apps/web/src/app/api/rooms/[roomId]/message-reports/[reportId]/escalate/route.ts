import type { NextRequest } from 'next/server';
import { proxyRoomReportEscalation } from '../../../../room-report-escalation-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; reportId: string }> };

export async function POST(request: NextRequest, context: RouteContext) {
  const { roomId, reportId } = await context.params;
  return proxyRoomReportEscalation(request, roomId, reportId);
}
