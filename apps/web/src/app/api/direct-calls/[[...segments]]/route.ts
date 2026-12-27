import type { NextRequest } from 'next/server';
import { proxyDirectCall } from '@/lib/direct-calls/proxy';

type Context = { params: Promise<{ segments?: string[] }> };

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest, context: Context) {
  return proxyDirectCall(request, (await context.params).segments ?? []);
}

export async function POST(request: NextRequest, context: Context) {
  return proxyDirectCall(request, (await context.params).segments ?? []);
}
