import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { request as httpsRequest } from 'node:https';
import type { SharedBrowserSupervisorConfiguration } from './shared-browser.config.service.js';

const UNAVAILABLE_MESSAGE = 'Shared browser is not available.';
const MAX_ACK_BYTES = 1_024;

function unavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException(UNAVAILABLE_MESSAGE);
}

function isExactAcknowledgement(value: string, key: 'ready' | 'updated' | 'stopped'): boolean {
  // Validate the wire shape as well as the parsed type so duplicate JSON keys cannot hide a false ack.
  return new RegExp(`^\\s*\\{\\s*"${key}"\\s*:\\s*true\\s*\\}\\s*$`, 'u').test(value);
}

@Injectable()
export class SharedBrowserSupervisorClient {
  async start(
    configuration: SharedBrowserSupervisorConfiguration,
    input: { sessionId: string; roomId: string; expiresAt: string },
  ): Promise<void> {
    await this.call(configuration, 'POST', '/v1/sessions', input, 'ready');
  }

  async setController(
    configuration: SharedBrowserSupervisorConfiguration,
    input: { sessionId: string; controllerUserId: string | null; revision: number },
  ): Promise<void> {
    await this.call(
      configuration,
      'PUT',
      `/v1/sessions/${encodeURIComponent(input.sessionId)}/controller`,
      { controllerUserId: input.controllerUserId, revision: input.revision },
      'updated',
    );
  }

  async stop(configuration: SharedBrowserSupervisorConfiguration, sessionId: string): Promise<void> {
    await this.call(
      configuration,
      'DELETE',
      `/v1/sessions/${encodeURIComponent(sessionId)}`,
      undefined,
      'stopped',
    );
  }

  private call(
    configuration: SharedBrowserSupervisorConfiguration,
    method: 'POST' | 'PUT' | 'DELETE',
    pathname: string,
    payload: Record<string, unknown> | undefined,
    acknowledgement: 'ready' | 'updated' | 'stopped',
  ): Promise<void> {
    const url = new URL(pathname, configuration.url);
    const body = payload === undefined ? undefined : Buffer.from(JSON.stringify(payload));

    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = () => {
        if (settled) return;
        settled = true;
        reject(unavailable());
      };

      const request = httpsRequest(url, {
        method,
        ca: configuration.ca,
        cert: configuration.cert,
        key: configuration.key,
        rejectUnauthorized: true,
        minVersion: 'TLSv1.2',
        headers: {
          accept: 'application/json',
          ...(body ? { 'content-type': 'application/json', 'content-length': String(body.byteLength) } : {}),
        },
        timeout: configuration.timeoutMs,
      }, (response) => {
        // Node's https client does not follow redirects. Reject every non-200 response.
        if (response.statusCode !== 200 || response.headers.location !== undefined) {
          response.destroy();
          fail();
          return;
        }

        const chunks: Buffer[] = [];
        let bytes = 0;
        response.on('data', (chunk: Buffer | string) => {
          const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          bytes += value.byteLength;
          if (bytes > MAX_ACK_BYTES) {
            fail();
            response.destroy();
            return;
          }
          chunks.push(value);
        });
        response.on('error', fail);
        response.on('end', () => {
          if (settled) return;
          try {
            const responseText = Buffer.concat(chunks).toString('utf8');
            if (!isExactAcknowledgement(responseText, acknowledgement)) throw unavailable();
            settled = true;
            resolve();
          } catch {
            fail();
          }
        });
      });

      request.on('timeout', () => {
        fail();
        request.destroy();
      });
      request.on('error', fail);
      if (body) request.write(body);
      request.end();
    });
  }
}
