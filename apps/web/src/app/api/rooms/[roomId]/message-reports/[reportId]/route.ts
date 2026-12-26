import { NextRequest } from 'next/server';
import { proxyRoomMessageReportReview } from '../../../room-message-report-review-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ roomId: string; reportId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { roomId, reportId } = await context.params;
  return proxyRoomMessageReportReview(request, roomId, reportId);
}
