import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../dist/app.js';
import { apiPort } from '../dist/config.js';

describe('API health', () => {
  let app;
  let configuredDatabaseUrl;
  beforeAll(async () => {
    configuredDatabaseUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    app = await createApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });
  afterAll(async () => {
    await app?.close();
    if (configuredDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = configuredDatabaseUrl;
  });

  it('reports process liveness over Fastify', async () => {
    const response = await app.inject({ method: 'GET', url: '/health/live' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it('reports the database as unavailable when readiness cannot be established', async () => {
    const response = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ statusCode: 503, message: { status: 'unavailable' } });
  });
});

describe('API port validation', () => {
  it('uses the development default and accepts valid ports', () => {
    expect(apiPort(undefined)).toBe(3001);
    expect(apiPort('1')).toBe(1);
    expect(apiPort('65535')).toBe(65535);
  });
  it.each(['', '0', '-1', '65536', '3001abc', '1.5', ' 3001'])('rejects %j', (value) => {
    expect(() => apiPort(value)).toThrow('API_PORT must be an integer between 1 and 65535');
  });
});
