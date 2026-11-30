import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../dist/app.js';
import { apiPort } from '../dist/config.js';

describe('API health', () => {
  let app;
  beforeAll(async () => {
    app = await createApp();
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });
  afterAll(async () => { await app?.close(); });

  it('reports process liveness over Fastify', async () => {
    const response = await app.inject({ method: 'GET', url: '/health/live' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it('does not present a nonexistent readiness check as healthy', async () => {
    const response = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(response.statusCode).toBe(404);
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
