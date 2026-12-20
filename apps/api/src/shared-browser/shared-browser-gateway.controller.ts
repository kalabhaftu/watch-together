import {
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
  readSharedBrowserGrantIntrospectionRequest,
  type SharedBrowserGrantIntrospectionResponse,
} from '../../../../packages/contracts/shared-browser-gateway.js';
import { SharedBrowserConfigService } from './shared-browser.config.service.js';
import { SharedBrowserGrantInspectionService } from './shared-browser-grant-inspection.service.js';

@Controller('internal/shared-browser')
export class SharedBrowserGatewayController {
  constructor(
    private readonly configuration: SharedBrowserConfigService,
    private readonly grants: SharedBrowserGrantInspectionService,
  ) {}

  @Post('grants/introspect')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async introspect(
    @Body() body: unknown,
    @Headers('authorization') authorization: string | undefined,
  ): Promise<SharedBrowserGrantIntrospectionResponse> {
    this.configuration.assertEnabled();
    if (!this.configuration.isGatewayAuthorizationValid(authorization)) {
      throw new UnauthorizedException('Gateway service authentication required.');
    }

    const input = readSharedBrowserGrantIntrospectionRequest(body);
    if (!input) return { grant: null };
    return this.grants.inspect(input.token);
  }
}
