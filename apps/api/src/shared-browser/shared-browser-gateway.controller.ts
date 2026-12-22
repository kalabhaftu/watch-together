import {
  BadRequestException,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Body,
  Headers,
  UnauthorizedException,
} from '@nestjs/common';
import {
  readSharedBrowserGrantIntrospectionBatchRequest,
  readSharedBrowserGrantIntrospectionRequest,
  type SharedBrowserGrantIntrospectionBatchResponse,
  type SharedBrowserGrantIntrospectionResponse,
} from '../../../../packages/contracts/shared-browser-gateway.js';
import {
  readSharedBrowserActivityLeaseRequest,
  type SharedBrowserActivityLeaseResponse,
} from '../../../../packages/contracts/shared-browser-activity.js';
import { SharedBrowserActivityService } from './shared-browser-activity.service.js';
import { SharedBrowserConfigService } from './shared-browser.config.service.js';
import { SharedBrowserGrantInspectionService } from './shared-browser-grant-inspection.service.js';

@Controller('internal/shared-browser')
export class SharedBrowserGatewayController {
  constructor(
    private readonly configuration: SharedBrowserConfigService,
    private readonly grants: SharedBrowserGrantInspectionService,
    private readonly activity: SharedBrowserActivityService,
  ) {}

  @Post('activity')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async recordActivity(
    @Body() body: unknown,
    @Headers('authorization') authorization: string | undefined,
  ): Promise<SharedBrowserActivityLeaseResponse> {
    this.authorizeGateway(authorization);
    const input = readSharedBrowserActivityLeaseRequest(body);
    if (!input) throw new BadRequestException('A valid shared-browser activity batch is required.');
    await this.activity.record(input);
    return { recorded: true };
  }

  @Post('grants/introspect')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async introspect(
    @Body() body: unknown,
    @Headers('authorization') authorization: string | undefined,
  ): Promise<SharedBrowserGrantIntrospectionResponse> {
    this.authorizeGateway(authorization);

    const input = readSharedBrowserGrantIntrospectionRequest(body);
    if (!input) return { grant: null };
    return this.grants.inspect(input.token);
  }

  @Post('grants/introspect-batch')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async introspectBatch(
    @Body() body: unknown,
    @Headers('authorization') authorization: string | undefined,
  ): Promise<SharedBrowserGrantIntrospectionBatchResponse> {
    this.authorizeGateway(authorization);
    const input = readSharedBrowserGrantIntrospectionBatchRequest(body);
    if (!input) throw new BadRequestException('A valid shared browser grant batch is required.');
    return this.grants.inspectMany(input.tokens);
  }

  private authorizeGateway(authorization: string | undefined): void {
    this.configuration.assertEnabled();
    if (!this.configuration.isGatewayAuthorizationValid(authorization)) {
      throw new UnauthorizedException('Gateway service authentication required.');
    }
  }
}
