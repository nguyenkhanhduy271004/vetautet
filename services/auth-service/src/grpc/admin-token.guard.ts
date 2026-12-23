import { Metadata, status } from '@grpc/grpc-js';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import { rpcError } from './rpc-error.js';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Lets through only callers holding the shared admin token. With no token configured, nobody passes. */
@Injectable()
export class AdminTokenGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('VETAUTET_ADMIN_TOKEN', '');
    const sent = String(context.switchToRpc().getContext<Metadata>().get('x-admin-token')[0] ?? '');
    if (!expected || !timingSafeEqual(digest(sent), digest(expected))) {
      throw rpcError(status.PERMISSION_DENIED, 'auth.forbidden_role');
    }
    return true;
  }
}
