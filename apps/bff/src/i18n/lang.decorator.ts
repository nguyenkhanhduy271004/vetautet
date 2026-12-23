import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { resolveLocale } from './locale.util.js';

/** Injects the request's resolved locale ('vi' | 'en'). */
export const Lang = createParamDecorator((_data: unknown, ctx: ExecutionContext) =>
  resolveLocale(ctx.switchToHttp().getRequest()),
);
