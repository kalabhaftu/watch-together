import { BadRequestException } from '@nestjs/common';
import {
  readAccountSessionMutation,
  type AccountSessionMutation,
} from '../../../../packages/contracts/account-sessions.js';

export function accountSessionMutationInput(value: unknown): AccountSessionMutation {
  const mutation = readAccountSessionMutation(value);
  if (!mutation) {
    throw new BadRequestException('Provide one valid session ID or choose to revoke other sessions.');
  }
  return mutation;
}
