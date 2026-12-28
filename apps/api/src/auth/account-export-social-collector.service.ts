import { Injectable } from '@nestjs/common';
import type { AccountExportResponse } from '../../../../packages/contracts/account-export.js';
import type { AccountExportQueryExecutor } from './account-export-page.js';
import { AccountExportFriendRequestsCollectorService } from './account-export-friend-requests-collector.service.js';
import { AccountExportFriendshipsCollectorService } from './account-export-friendships-collector.service.js';
import { AccountExportBlocksCollectorService } from './account-export-blocks-collector.service.js';
import { AccountExportDirectMessagesCollectorService } from './account-export-direct-messages-collector.service.js';

@Injectable()
export class AccountExportSocialCollectorService {
  constructor(
    private readonly friendRequests: AccountExportFriendRequestsCollectorService,
    private readonly friendships: AccountExportFriendshipsCollectorService,
    private readonly blocks: AccountExportBlocksCollectorService,
    private readonly directMessages: AccountExportDirectMessagesCollectorService,
  ) {}

  async collect(userId: string, query: AccountExportQueryExecutor): Promise<AccountExportResponse['social']> {
    const friendRequests = await this.friendRequests.collect(userId, query);
    const friendships = await this.friendships.collect(userId, query);
    const blocks = await this.blocks.collect(userId, query);
    const directMessages = await this.directMessages.collect(userId, query);

    return { friendRequests, friendships, blocks, directMessages };
  }
}
