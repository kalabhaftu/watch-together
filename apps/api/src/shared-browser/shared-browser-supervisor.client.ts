import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { request as httpsRequest } from 'node:https';
import { isSharedBrowserUuid } from '../../../../packages/contracts/shared-browser.js';
import {
  readSharedBrowserCloudProfilesResponse,
  type SharedBrowserCloudProfilesResponse,
} from '../../../../packages/contracts/shared-browser-cloud-profiles.js';
import {
  readSharedBrowserScreenPresetsResponse,
  type SharedBrowserScreenPresetsResponse,
} from '../../../../packages/contracts/shared-browser-screen-presets.js';
import {
  isSharedBrowserCapacityResponse,
  readSharedBrowserSupervisorControllerRequest,
  readSharedBrowserSupervisorControllerResponse,
  readSharedBrowserSupervisorStartRequest,
  readSharedBrowserSupervisorStartResponse,
  readSharedBrowserSupervisorStatusResponse,
  readSharedBrowserSupervisorStopResponse,
  type SharedBrowserSupervisorControllerRequest,
  type SharedBrowserSupervisorStartRequest,
} from '../../../../packages/contracts/shared-browser-supervisor.js';
import type { SharedBrowserSupervisorConfiguration } from './shared-browser.config.service.js';

const UNAVAILABLE_MESSAGE = 'Shared browser is not available.';
const MAX_ACK_BYTES = 1_024;
const MAX_PROFILES_BYTES = 8_192;
type Acknowledgement = 'ready' | 'updated' | 'stopped' | 'running';

export class SharedBrowserCapacityException extends ServiceUnavailableException {
  constructor() {
    super({ code: 'SHARED_BROWSER_CAPACITY', message: 'All shared browser slots are in use. Try again after a session ends.' });
  }
}

function isCapacityResponse(value: string): boolean {
  if (!/^\s*\{\s*"code"\s*:\s*"SHARED_BROWSER_CAPACITY"\s*\}\s*$/u.test(value)) return false;
  try {
    return isSharedBrowserCapacityResponse(JSON.parse(value) as unknown);
  } catch {
    return false;
  }
}

function unavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException(UNAVAILABLE_MESSAGE);
}

function isExactAcknowledgement(value: string, key: 'ready' | 'updated' | 'stopped'): boolean {
  // Validate the wire shape as well as the parsed type so duplicate JSON keys cannot hide a false ack.
  if (!new RegExp(`^\\s*\\{\\s*"${key}"\\s*:\\s*true\\s*\\}\\s*$`, 'u').test(value)) return false;
  try {
    const payload: unknown = JSON.parse(value);
    if (key === 'ready') return readSharedBrowserSupervisorStartResponse(payload) !== null;
    if (key === 'updated') return readSharedBrowserSupervisorControllerResponse(payload) !== null;
    return readSharedBrowserSupervisorStopResponse(payload) !== null;
  } catch {
    return false;
  }
}

@Injectable()
export class SharedBrowserSupervisorClient {
  async screenPresets(configuration: SharedBrowserSupervisorConfiguration): Promise<SharedBrowserScreenPresetsResponse> {
    return this.call(configuration, 'GET', '/v1/screen-presets', undefined, 'screen-presets');
  }

  async cloudProfiles(configuration: SharedBrowserSupervisorConfiguration): Promise<SharedBrowserCloudProfilesResponse> {
    return this.call(configuration, 'GET', '/v1/cloud/profiles', undefined, 'profiles');
  }

  async health(configuration: SharedBrowserSupervisorConfiguration): Promise<void> {
    await this.call(configuration, 'GET', '/v1/health', undefined, 'ready');
  }

  async start(
    configuration: SharedBrowserSupervisorConfiguration,
    input: SharedBrowserSupervisorStartRequest,
  ): Promise<boolean> {
    const request = readSharedBrowserSupervisorStartRequest(input);
    if (!request) throw unavailable();
    return await this.call(configuration, 'POST', '/v1/sessions', request, 'ready') === true;
  }

  async setController(
    configuration: SharedBrowserSupervisorConfiguration,
    input: { sessionId: string } & SharedBrowserSupervisorControllerRequest,
  ): Promise<void> {
    if (!isSharedBrowserUuid(input.sessionId)) throw unavailable();
    const request = readSharedBrowserSupervisorControllerRequest({
      controllerUserId: input.controllerUserId,
      revision: input.revision,
    });
    if (!request) throw unavailable();
    await this.call(
      configuration,
      'PUT',
      `/v1/sessions/${encodeURIComponent(input.sessionId)}/controller`,
      request,
      'updated',
    );
  }

  async stop(configuration: SharedBrowserSupervisorConfiguration, sessionId: string): Promise<void> {
    if (!isSharedBrowserUuid(sessionId)) throw unavailable();
    await this.call(
      configuration,
      'DELETE',
      `/v1/sessions/${encodeURIComponent(sessionId)}`,
      undefined,
      'stopped',
    );
  }

  async isRunning(configuration: SharedBrowserSupervisorConfiguration, sessionId: string): Promise<boolean> {
    const status = await this.status(configuration, sessionId);
    if (status === 'starting') throw unavailable();
    return status === 'running';
  }

  async status(configuration: SharedBrowserSupervisorConfiguration, sessionId: string): Promise<'starting' | 'running' | 'stopped'> {
    if (!isSharedBrowserUuid(sessionId)) throw unavailable();
    const result = await this.call(configuration, 'GET', `/v1/sessions/${encodeURIComponent(sessionId)}/status`, undefined, 'running');
    return result === 'starting' ? 'starting' : result ? 'running' : 'stopped';
  }

  private call(
    configuration: SharedBrowserSupervisorConfiguration,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    pathname: string,
    payload: Record<string, unknown> | undefined,
    acknowledgement: Acknowledgement,
  ): Promise<boolean | 'starting'>;
  private call(
    configuration: SharedBrowserSupervisorConfiguration,
    method: 'GET',
    pathname: '/v1/cloud/profiles',
    payload: undefined,
    acknowledgement: 'profiles',
  ): Promise<SharedBrowserCloudProfilesResponse>;
  private call(
    configuration: SharedBrowserSupervisorConfiguration,
    method: 'GET',
    pathname: '/v1/screen-presets',
    payload: undefined,
    acknowledgement: 'screen-presets',
  ): Promise<SharedBrowserScreenPresetsResponse>;
  private call(
    configuration: SharedBrowserSupervisorConfiguration,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    pathname: string,
    payload: Record<string, unknown> | undefined,
    acknowledgement: Acknowledgement | 'profiles' | 'screen-presets',
  ): Promise<boolean | 'starting' | SharedBrowserCloudProfilesResponse | SharedBrowserScreenPresetsResponse> {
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
        // Only a session start may return the bounded capacity response.
        const capacityCandidate = method === 'POST' && pathname === '/v1/sessions' && response.statusCode === 503;
        if ((!capacityCandidate && response.statusCode !== 200) || response.headers.location !== undefined) {
          response.destroy();
          fail();
          return;
        }

        const chunks: Buffer[] = [];
        let bytes = 0;
        response.on('data', (chunk: Buffer | string) => {
          const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          bytes += value.byteLength;
          if (bytes > (acknowledgement === 'profiles' ? MAX_PROFILES_BYTES : MAX_ACK_BYTES)) {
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
            if (acknowledgement === 'screen-presets') {
              const presets = readSharedBrowserScreenPresetsResponse(JSON.parse(responseText) as unknown);
              if (!presets) throw unavailable();
              settled = true;
              resolve(presets);
              return;
            }
            if (acknowledgement === 'profiles') {
              const profiles = readSharedBrowserCloudProfilesResponse(JSON.parse(responseText) as unknown);
              if (!profiles) throw unavailable();
              settled = true;
              resolve(profiles);
              return;
            }
            if (capacityCandidate) {
              if (isCapacityResponse(responseText)) {
                settled = true;
                reject(new SharedBrowserCapacityException());
              } else fail();
              return;
            }
            if (acknowledgement === 'running') {
              // Reject duplicate keys before parsing, as with the other acknowledgements.
              if (!/^\s*\{\s*"running"\s*:\s*(?:true|false)(?:\s*,\s*"starting"\s*:\s*true)?\s*\}\s*$/u.test(responseText)) throw unavailable();
              const status = readSharedBrowserSupervisorStatusResponse(JSON.parse(responseText) as unknown);
              if (!status) throw unavailable();
              settled = true;
              resolve(status.starting ? 'starting' : status.running);
              return;
            }
            if (acknowledgement === 'ready' && method === 'POST' && pathname === '/v1/sessions') {
              if (!/^\s*\{\s*"ready"\s*:\s*(?:true|false)\s*\}\s*$/u.test(responseText)) throw unavailable();
              const result = readSharedBrowserSupervisorStartResponse(JSON.parse(responseText) as unknown);
              if (!result) throw unavailable();
              settled = true;
              resolve(result.ready);
              return;
            }
            if (!isExactAcknowledgement(responseText, acknowledgement)) throw unavailable();
            settled = true;
            resolve(true);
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
