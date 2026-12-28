import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';

type RequestContext = { id?: string; method?: string; routeOptions?: { url?: string } };
const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);
const MAX_EVENTS_PER_MINUTE = 30;

@Injectable()
export class ErrorEventLogger {
  private minute = 0;
  private emitted = 0;
  private suppressed = 0;

  record(exception: unknown, request: RequestContext, status: number): string | null {
    const now = Date.now();
    const minute = Math.floor(now / 60_000);
    if (minute !== this.minute) {
      this.minute = minute;
      this.emitted = 0;
    }
    if (this.emitted >= MAX_EVENTS_PER_MINUTE) {
      this.suppressed++;
      return null;
    }
    this.emitted++;
    const id = randomUUID();
    const template = request.routeOptions?.url;
    const route = template && template.length <= 160 && /^\/[A-Za-z0-9_/:.*-]*$/u.test(template) ? template : '<unmatched>';
    // Hash frames only. Messages, request URLs, headers and bodies may contain secrets.
    const frames = exception instanceof Error ? exception.stack?.split('\n').slice(1, 7).join('\n') : undefined;
    const fingerprint = frames ? createHash('sha256').update(frames).digest('hex').slice(0, 16) : null;
    process.stderr.write(JSON.stringify({
      event: 'http.server_error', time: new Date(now).toISOString(), id, status,
      requestId: request.id && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(request.id) ? request.id : null,
      method: request.method && METHODS.has(request.method) ? request.method : 'OTHER',
      route, fingerprint, suppressed: this.suppressed,
    }) + '\n');
    this.suppressed = 0;
    return id;
  }
}
