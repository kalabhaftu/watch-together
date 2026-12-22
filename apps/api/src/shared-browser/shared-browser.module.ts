import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SharedBrowserConfigService } from './shared-browser.config.service.js';
import { SharedBrowserActivityService } from './shared-browser-activity.service.js';
import { SharedBrowserController } from './shared-browser.controller.js';
import { SharedBrowserGatewayController } from './shared-browser-gateway.controller.js';
import { SharedBrowserGrantInspectionService } from './shared-browser-grant-inspection.service.js';
import { SharedBrowserIdleShutdownService } from './shared-browser-idle-shutdown.service.js';
import { SharedBrowserLifecycleService } from './shared-browser.lifecycle.service.js';
import { SharedBrowserPermissionsService } from './shared-browser-permissions.service.js';
import { SharedBrowserRecoveryService } from './shared-browser-recovery.service.js';
import { SharedBrowserSupervisorClient } from './shared-browser-supervisor.client.js';

@Module({
  imports: [AuthModule],
  controllers: [SharedBrowserController, SharedBrowserGatewayController],
  providers: [
    SharedBrowserConfigService,
    SharedBrowserActivityService,
    SharedBrowserGrantInspectionService,
    SharedBrowserIdleShutdownService,
    SharedBrowserLifecycleService,
    SharedBrowserPermissionsService,
    SharedBrowserRecoveryService,
    SharedBrowserSupervisorClient,
  ],
  exports: [SharedBrowserConfigService, SharedBrowserLifecycleService],
})
export class SharedBrowserModule {}
