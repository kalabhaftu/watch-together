import { STATUS_CODES } from 'node:http';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, InternalServerErrorException } from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import { ErrorEventLogger } from './error-event-logger.js';

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly events: ErrorEventLogger,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const adapter = this.adapterHost.httpAdapter;
    const base = new BaseExceptionFilter(adapter);
    const http = host.switchToHttp();
    const response = http.getResponse();
    const request = http.getRequest<{ id?: string; method?: string; routeOptions?: { url?: string } }>();

    if (exception instanceof HttpException) {
      if (exception.getStatus() >= 500) this.record(exception, request, response, exception.getStatus());
      base.catch(exception, host);
      return;
    }

    // Fastify can produce HTTP errors before a controller handles the request.
    if (base.isHttpError(exception) && exception.statusCode >= 400 && exception.statusCode < 500) {
      const status = exception.statusCode;
      base.catch(new HttpException({ statusCode: status, message: STATUS_CODES[status] ?? 'Request failed' }, status), host);
      return;
    }

    this.record(exception, request, response, 500);
    base.catch(new InternalServerErrorException(), host);
  }

  private record(exception: unknown, request: { id?: string; method?: string; routeOptions?: { url?: string } }, response: unknown, status: number): void {
    const id = this.events.record(exception, request, status);
    const adapter = this.adapterHost.httpAdapter;
    if (id && !adapter.isHeadersSent(response)) adapter.setHeader(response, 'X-Error-Id', id);
  }
}
