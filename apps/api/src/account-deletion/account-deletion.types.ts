import type { ApplicationDatabase } from '../database/database.service.js';

export type AccountDeletionTransaction = Parameters<Parameters<ApplicationDatabase['transaction']>[0]>[0];
