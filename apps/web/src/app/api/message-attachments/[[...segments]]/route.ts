import type { NextRequest } from 'next/server';
import { proxyMessageAttachmentRequest, rejectMessageAttachmentMethod } from './message-attachment-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ segments?: string[] }> };

export async function GET(request: NextRequest, context: RouteContext) {
  return proxyMessageAttachmentRequest(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return proxyMessageAttachmentRequest(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return proxyMessageAttachmentRequest(request, context);
}

export async function HEAD(request: NextRequest) {
  return rejectMessageAttachmentMethod(request);
}

export async function PUT(request: NextRequest) {
  return rejectMessageAttachmentMethod(request);
}

export async function PATCH(request: NextRequest) {
  return rejectMessageAttachmentMethod(request);
}
