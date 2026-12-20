import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SharedBrowserConfigService } from './shared-browser.config.service.js';
import { SharedBrowserController } from './shared-browser.controller.js';
import { SharedBrowserLifecycleService } from './shared-browser.lifecycle.service.js';
import { SharedBrowserPermissionsService } from './shared-browser-permissions.service.js';
import { SharedBrowserSupervisorClient } from './shared-browser-supervisor.client.js';

@Module({
  imports: [AuthModule],
  controllers: [SharedBrowserController],
  providers: [
    SharedBrowserConfigService,
    SharedBrowserLifecycleService,
    SharedBrowserPermissionsService,
    SharedBrowserSupervisorClient,
  ],
  exports: [SharedBrowserConfigService, SharedBrowserLifecycleService],
})
export class SharedBrowserModule {}
