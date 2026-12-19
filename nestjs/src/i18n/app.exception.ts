import { HttpException, HttpStatus } from '@nestjs/common';

export interface TranslatableBody {
  /** i18n_message key, e.g. 'user.username_taken' */
  code: string;
  args?: Record<string, string | number>;
}

/**
 * HttpException whose message is an i18n key (+ placeholders). The global filter translates it
 * into the caller's language. For keys without placeholders, built-in exceptions work too:
 * `throw new NotFoundException('user.not_found')`.
 */
export class AppException extends HttpException {
  constructor(status: HttpStatus, code: string, args?: Record<string, string | number>) {
    super({ code, args } satisfies TranslatableBody, status);
  }
}
