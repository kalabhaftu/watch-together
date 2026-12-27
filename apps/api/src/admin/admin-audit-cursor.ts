import { BadRequestException } from '@nestjs/common';
import {
  isAdminAuditAction, isAdminAuditCursor, isAdminAuditId, isAdminAuditTime, type AdminAuditEntry,
} from '../../../../packages/contracts/admin-audit.js';

export type AdminAuditPosition = Pick<AdminAuditEntry, 'occurredAt' | 'action' | 'id'>;

export function readAdminAuditPosition(value: unknown): AdminAuditPosition | null {
  if (value === undefined) return null;
  if (!isAdminAuditCursor(value)) throw new BadRequestException('Invalid audit cursor.');
  try {
    const bytes = Buffer.from(value, 'base64url');
    if (bytes.toString('base64url') !== value) throw new Error();
    const parts: unknown = JSON.parse(bytes.toString('utf8'));
    if (!Array.isArray(parts) || parts.length !== 3 || !isAdminAuditTime(parts[0]) ||
      !isAdminAuditAction(parts[1]) || !isAdminAuditId(parts[2])) throw new Error();
    return { occurredAt: parts[0], action: parts[1], id: parts[2] };
  } catch {
    throw new BadRequestException('Invalid audit cursor.');
  }
}

export function writeAdminAuditPosition(position: AdminAuditPosition): string {
  return Buffer.from(JSON.stringify([position.occurredAt, position.action, position.id])).toString('base64url');
}
