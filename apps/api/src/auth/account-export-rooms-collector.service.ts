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
    const [memberships, authoredMessages, reactions, activity, targetedInvitations] = await Promise.all([
      this.memberships.collect(userId, query),
      this.messages.collect(userId, query),
      this.reactions.collect(userId, query),
      this.activity.collect(userId, query),
      this.targetedInvitations.collect(userId, query),
    ]);

    return { memberships, authoredMessages, reactions, activity, targetedInvitations };
  }
}
