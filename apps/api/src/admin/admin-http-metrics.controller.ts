import { Controller, Get, Header, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { DatabaseService } from '../database/database.service.js';
import { HttpMetricsService } from '../observability/http-metrics.service.js';
import { HttpMetricsClusterService } from '../observability/http-metrics-cluster.service.js';
import { AdminAccessService } from './admin-access.service.js';

@Controller('admin/http-metrics')
export class AdminHttpMetricsController {
  constructor(
    private readonly auth: AuthService,
    private readonly database: DatabaseService,
    private readonly access: AdminAccessService,
    private readonly metrics: HttpMetricsService,
    private readonly cluster: HttpMetricsClusterService,
  ) {}

  private async authorize(request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    await this.database.db.transaction((tx) => this.access.lockEligibleAccount(tx, user.id));
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async get(@Req() request: SessionRequest) {
    await this.authorize(request);
    return this.metrics.snapshot();
  }

  @Get('cluster')
  @Header('Cache-Control', 'private, no-store')
  async getCluster(@Req() request: SessionRequest) {
    await this.authorize(request);
    return this.cluster.snapshot();
  }
}
