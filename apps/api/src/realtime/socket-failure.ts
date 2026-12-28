import { HttpException } from '@nestjs/common';

export function socketFailure(error: unknown): 'revoked' | 'unavailable' {
  return error instanceof HttpException && [401, 403, 404].includes(error.getStatus())
    ? 'revoked' : 'unavailable';
}
