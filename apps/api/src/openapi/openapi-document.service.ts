import { Injectable, RequestMethod } from '@nestjs/common';
import {
  HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA, ROUTE_ARGS_METADATA,
} from '@nestjs/common/constants.js';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';
import { DEV_SESSION_COOKIE, PROD_SESSION_COOKIE } from '../auth/auth.constants.js';
import { API_VERSION_PREFIX } from '../api-version-url.js';
import { operationContracts } from './openapi-operation-contracts.js';

const methods = new Map<RequestMethod, string>([
  [RequestMethod.GET, 'get'], [RequestMethod.POST, 'post'], [RequestMethod.PUT, 'put'],
  [RequestMethod.PATCH, 'patch'], [RequestMethod.DELETE, 'delete'],
  [RequestMethod.HEAD, 'head'], [RequestMethod.OPTIONS, 'options'],
]);

const publicOperations = new Set([
  'HealthController.live', 'HealthController.ready', 'OpenApiController.document',
  'AuthController.register', 'AuthController.login', 'AuthController.logout',
  'AuthController.resendVerification', 'AuthController.requestPasswordReset',
  'AuthController.resetPassword', 'AuthController.verifyEmail',
  'GuestAccountController.start', 'AccountEmailChangeController.confirm',
  'RoomGuestAccessController.join',
]);

function paths(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === 'string');
  return [''];
}

function openApiPath(prefix: string, route: string): string | null {
  const path = '/' + [prefix, route].join('/').split('/').filter(Boolean).join('/');
  // Nest also supports wildcards and regular expressions that OpenAPI cannot express directly.
  if (/[*?()+]/.test(path)) return null;
  return path.replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, '{$1}');
}

function securityFor(operation: string): Record<string, string[]>[] {
  if (publicOperations.has(operation)) return [];
  if (operation === 'RoomGuestAccessController.promote') return [{ accountSession: [], roomGuestSession: [] }];
  if (operation.startsWith('RoomGuestAccessController.')) return [{ roomGuestSession: [] }];
  return [{ accountSession: [] }];
}

function argumentMetadata(controller: Function, method: string): Record<string, { data?: unknown }> {
  return Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, method) ?? {};
}

@Injectable()
export class OpenApiDocumentService {
  private document?: Record<string, unknown>;

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
  ) {}

  getDocument(): Record<string, unknown> {
    if (this.document) return this.document;
    const routes: Record<string, Record<string, unknown>> = {};
    for (const wrapper of this.discovery.getControllers()) {
      const controller = wrapper.metatype;
      if (!controller?.prototype) continue;
      const prototype = controller.prototype as Record<string, unknown>;
      const prefixes = paths(Reflect.getMetadata(PATH_METADATA, controller));
      for (const name of this.scanner.getAllMethodNames(prototype)) {
        const handler = prototype[name];
        if (typeof handler !== 'function') continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
        const verb = method === undefined ? undefined : methods.get(method);
        const route = Reflect.getMetadata(PATH_METADATA, handler) as unknown;
        if (!verb || route === undefined) continue;
        const operation = controller.name + '.' + name;
        const contract = operationContracts[operation];
        const args = argumentMetadata(controller, name);
        for (const prefix of prefixes) {
          for (const part of paths(route)) {
            const path = openApiPath(prefix, part);
            if (!path || path === '/internal' || path.startsWith('/internal/')) continue;
            const status = Reflect.getMetadata(HTTP_CODE_METADATA, handler) as number | undefined;
            const success = String(status ?? (method === RequestMethod.POST ? 201 : 200));
            const parameters: Record<string, unknown>[] = [];
            for (const match of path.matchAll(/\{([^}]+)\}/g)) {
              parameters.push({ name: match[1], in: 'path', required: true, schema: { type: 'string' } });
            }
            for (const query of contract?.query ?? []) parameters.push({ ...query, in: 'query', required: query.required ?? false });
            for (const header of contract?.headers ?? []) parameters.push({ ...header, in: 'header', required: header.required ?? false });
            const responseTypes = contract?.responseMediaType ?? 'application/json';
            const content = contract?.response ? Object.fromEntries(
              (Array.isArray(responseTypes) ? responseTypes : [responseTypes]).map((type) => [type, { schema: contract.response }]),
            ) : undefined;
            const responses: Record<string, unknown> = {
              [success]: {
                description: success === '204' ? 'No content' : 'Successful response',
                ...(content && success !== '204' ? { content } : {}),
                ...(contract?.supportsNotModified ? { headers: { ETag: { schema: { type: 'string' } } } } : {}),
              },
              default: { description: 'Request failed. The status and response depend on the operation.' },
              ...(contract?.supportsByteRanges ? {
                '206': { description: 'Requested byte range', ...(content ? { content } : {}) },
                '416': { description: 'Requested byte range is not satisfiable' },
              } : {}),
              ...(contract?.supportsNotModified ? {
                '304': { description: 'The authorized response is unchanged', headers: { ETag: { schema: { type: 'string' } } } },
              } : {}),
            };
            const hasBody = Object.keys(args).some((key) => key.startsWith('3:'));
            const routeItem = routes[path] ??= {};
            routeItem[verb] = {
              operationId: operation.replace('.', '_'),
              tags: [controller.name.replace(/Controller$/, '')],
              security: securityFor(operation),
              ...(contract?.description ? { description: contract.description } : {}),
              ...(contract?.sseEvents ? { 'x-sse-events': contract.sseEvents } : {}),
              ...(parameters.length ? { parameters } : {}),
              ...(!contract?.noBody && (contract?.body || hasBody) ? {
                requestBody: {
                  required: !!contract?.body && contract.bodyRequired !== false,
                  content: { [contract?.bodyMediaType ?? 'application/json']: { schema: contract?.body ?? {} } },
                },
              } : {}),
              responses,
              ...((!contract?.noBody && !contract?.body && hasBody) || (!contract?.response && success !== '204')
                ? { 'x-schema-coverage': 'partial' } : {}),
            };
          }
        }
      }
    }
    const production = process.env.NODE_ENV === 'production';
    this.document = {
      openapi: '3.0.3',
      info: {
        title: 'Watch API',
        version: '0.0.0',
        description: 'Routes are discovered from Nest controllers. Schemas are incremental; runtime validation remains authoritative. Internal service routes are excluded.',
      },
      servers: [
        { url: API_VERSION_PREFIX, description: 'Version 1' },
        { url: '/', description: 'Legacy unversioned routes' },
      ],
      paths: Object.fromEntries(Object.entries(routes).sort(([a], [b]) => a.localeCompare(b))),
      components: {
        securitySchemes: {
          accountSession: { type: 'apiKey', in: 'cookie', name: production ? PROD_SESSION_COOKIE : DEV_SESSION_COOKIE },
          roomGuestSession: { type: 'apiKey', in: 'cookie', name: production ? '__Host-watch_guest' : 'watch_guest' },
        },
      },
    };
    return this.document;
  }
}
