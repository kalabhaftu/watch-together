import { Injectable } from '@nestjs/common';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import type { AccountExportQueryExecutor } from './account-export-page.js';
import { AccountExportRoomMembershipsCollectorService } from './account-export-room-memberships-collector.service.js';
import { AccountExportRoomMessagesCollectorService } from './account-export-room-messages-collector.service.js';
import { AccountExportRoomReactionsCollectorService } from './account-export-room-reactions-collector.service.js';
import { AccountExportRoomActivityCollectorService } from './account-export-room-activity-collector.service.js';
import { AccountExportTargetedInvitationsCollectorService } from './account-export-targeted-invitations-collector.service.js';

@Injectable()
export class AccountExportRoomsCollectorService {
  constructor(
    private readonly memberships: AccountExportRoomMembershipsCollectorService,
    private readonly messages: AccountExportRoomMessagesCollectorService,
    private readonly reactions: AccountExportRoomReactionsCollectorService,
    private readonly activity: AccountExportRoomActivityCollectorService,
    private readonly targetedInvitations: AccountExportTargetedInvitationsCollectorService,
  ) {}

  async collect(userId: string, query: AccountExportQueryExecutor): Promise<AccountExportResponse['rooms']> {
    const memberships = await this.memberships.collect(userId, query);
    const authoredMessages = await this.messages.collect(userId, query);
    const reactions = await this.reactions.collect(userId, query);
    const activity = await this.activity.collect(userId, query);
    const targetedInvitations = await this.targetedInvitations.collect(userId, query);

    return { memberships, authoredMessages, reactions, activity, targetedInvitations };
  }
}
