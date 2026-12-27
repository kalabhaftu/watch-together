import { Injectable } from '@nestjs/common';
import { SharedBrowserConfigService } from './shared-browser.config.service.js';
import { SharedBrowserSupervisorClient } from './shared-browser-supervisor.client.js';

@Injectable()
export class SharedBrowserHealthService {
  constructor(
    private readonly configuration: SharedBrowserConfigService,
    private readonly supervisor: SharedBrowserSupervisorClient,
  ) {}

  async get(): Promise<'ready' | 'unavailable' | 'disabled'> {
    if (!this.configuration.isEnabled()) return 'disabled';
    try {
      await this.supervisor.health(this.configuration.supervisor());
      return 'ready';
    } catch {
      return 'unavailable';
    }
  }
}
