import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  ServiceUnavailableException,
} from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { databaseUrl } from '../config.js';
import * as schema from './schema.js';

export type ApplicationDatabase = NodePgDatabase<typeof schema>;
const DATABASE_POOL_MAX = 10;

function safeDatabaseErrorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) return null;
  const code = error.code;
  return typeof code === 'string' && /^[A-Za-z0-9_]+$/.test(code) ? code : null;
}

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: Pool | undefined;
  private readonly client: ApplicationDatabase | undefined;
  private previousReadiness: boolean | null = null;

  constructor() {
    const connectionString = databaseUrl(process.env.DATABASE_URL);
    if (!connectionString) return;

    this.pool = new Pool({
      connectionString,
      max: DATABASE_POOL_MAX,
      connectionTimeoutMillis: 5_000,
      query_timeout: 10_000,
      statement_timeout: 10_000,
      idleTimeoutMillis: 30_000,
      application_name: 'watch-api',
    });
    this.pool.on('error', (error: unknown) => {
      const code = safeDatabaseErrorCode(error);
      this.logger.error(`An idle PostgreSQL connection failed${code ? ` (${code})` : ''}.`);
    });
    this.client = drizzle(this.pool, { schema });
  }

  get db(): ApplicationDatabase {
    if (!this.client) {
      throw new ServiceUnavailableException('Database is not configured');
    }
    return this.client;
  }

  /** Local pool counters only. No connection strings or database queries are exposed. */
  poolSnapshot() {
    if (!this.pool) return null;
    return {
      scope: 'instance' as const,
      maximum: DATABASE_POOL_MAX,
      total: this.pool.totalCount,
      idle: this.pool.idleCount,
      waiting: this.pool.waitingCount,
    };
  }

  async isReady(): Promise<boolean> {
    if (!this.pool) {
      this.recordReadiness(false, 'not_configured');
      return false;
    }
    try {
      await this.pool.query('select 1');
      this.recordReadiness(true);
      return true;
    } catch (error) {
      this.recordReadiness(false, safeDatabaseErrorCode(error));
      return false;
    }
  }

  private recordReadiness(ready: boolean, errorCode: string | null = null): void {
    if (this.previousReadiness === ready) return;
    const wasReady = this.previousReadiness;
    this.previousReadiness = ready;
    if (ready) {
      if (wasReady === false) this.logger.log('PostgreSQL readiness restored.');
      return;
    }
    this.logger.warn(`PostgreSQL is not ready${errorCode ? ` (${errorCode})` : ''}.`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool?.end();
  }
}
