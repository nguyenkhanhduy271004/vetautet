import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { status as GrpcStatus } from '@grpc/grpc-js';
import type { Request, Response } from 'express';
import type { TranslatableBody } from './app.exception.js';
import type { Locale } from './i18n.constants.js';
import { I18nService } from './i18n.service.js';
import { resolveLocale } from './locale.util.js';
import type { ValidationIssue } from './validation.js';

interface ErrorBody {
  statusCode: number;
  error: string;
  /** Stable machine-readable code (the i18n key) - clients can branch on it regardless of language. */
  code: string;
  message: string | string[];
  errors?: { field: string; code: string; message: string }[];
}

// Messages Nest/Passport/Multer produce on their own: replaced by the generic http.<status> text.
const FRAMEWORK_DEFAULTS = /^(Unauthorized|Forbidden( resource)?|Not Found|Bad Request|Internal server error|Conflict|Payload Too Large|File too large|Too Many Requests|Cannot (GET|POST|PUT|PATCH|DELETE) .*)$/i;

const GRPC_TO_HTTP: Partial<Record<number, [HttpStatus, string]>> = {
  [GrpcStatus.INVALID_ARGUMENT]: [HttpStatus.BAD_REQUEST, 'grpc.invalid_argument'],
  [GrpcStatus.NOT_FOUND]: [HttpStatus.NOT_FOUND, 'grpc.not_found'],
  [GrpcStatus.ALREADY_EXISTS]: [HttpStatus.CONFLICT, 'grpc.already_exists'],
  [GrpcStatus.FAILED_PRECONDITION]: [HttpStatus.CONFLICT, 'grpc.failed_precondition'],
  [GrpcStatus.PERMISSION_DENIED]: [HttpStatus.FORBIDDEN, 'grpc.permission_denied'],
  [GrpcStatus.UNAUTHENTICATED]: [HttpStatus.UNAUTHORIZED, 'http.401'],
  [GrpcStatus.RESOURCE_EXHAUSTED]: [HttpStatus.TOO_MANY_REQUESTS, 'grpc.resource_exhausted'],
  [GrpcStatus.UNAVAILABLE]: [HttpStatus.SERVICE_UNAVAILABLE, 'grpc.unavailable'],
  [GrpcStatus.DEADLINE_EXCEEDED]: [HttpStatus.GATEWAY_TIMEOUT, 'grpc.deadline_exceeded'],
};

const isGrpcError = (e: unknown): e is { code: number; details?: string } =>
  !!e && typeof e === 'object' && typeof (e as { code?: unknown }).code === 'number' && 'details' in e;

/**
 * Every HTTP error leaves through here: its message is looked up in i18n_message (by key) and
 * rendered in the caller's language. Unknown plain-text messages pass through unchanged.
 */
@Catch()
export class I18nExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpError');

  constructor(private readonly i18n: I18nService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    if (res.headersSent) {
      // e.g. an SSE stream failing mid-way: nothing sensible left to send.
      res.end();
      return;
    }
    const body = this.toBody(exception, resolveLocale(req));
    if (body.statusCode >= 500) {
      this.logger.error(`${req.method} ${req.url} -> ${body.statusCode}`, (exception as Error)?.stack);
    }
    res.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown, locale: Locale): ErrorBody {
    if (exception instanceof HttpException) return this.fromHttp(exception, locale);

    if (isGrpcError(exception)) {
      // The order service names some mistakes of the back office, e.g. TRIP_HAS_TICKETS.
      const named = `order.error.${exception.details}`;
      if (exception.code === GrpcStatus.INVALID_ARGUMENT && this.i18n.has(named)) {
        return this.body(HttpStatus.BAD_REQUEST, named, this.i18n.t(named, locale));
      }
      const [status, code] = GRPC_TO_HTTP[exception.code] ?? [HttpStatus.INTERNAL_SERVER_ERROR, 'http.500'];
      return this.body(status, code, this.i18n.t(code, locale));
    }

    return this.body(HttpStatus.INTERNAL_SERVER_ERROR, 'http.500', this.i18n.t('http.500', locale));
  }

  private fromHttp(exception: HttpException, locale: Locale): ErrorBody {
    const status = exception.getStatus();
    const response = exception.getResponse();
    const generic = `http.${status}`;

    if (response && typeof response === 'object') {
      const r = response as Partial<TranslatableBody> & { message?: unknown; issues?: ValidationIssue[] };

      if (r.code === 'validation.failed' && Array.isArray(r.issues)) {
        const errors = r.issues.map((issue) => ({
          field: issue.field,
          code: issue.code,
          message: this.translateIssue(issue, locale),
        }));
        return { ...this.body(status, r.code, errors.map((e) => e.message)), errors };
      }
      if (typeof r.code === 'string') {
        return this.body(status, r.code, this.i18n.t(r.code, locale, r.args));
      }
      if (typeof r.message === 'string') return this.fromMessage(status, r.message, locale);
      if (Array.isArray(r.message)) return this.body(status, generic, r.message.map(String));
    }
    if (typeof response === 'string') return this.fromMessage(status, response, locale);
    return this.body(status, generic, this.i18n.t(generic, locale));
  }

  private fromMessage(status: number, message: string, locale: Locale): ErrorBody {
    if (this.i18n.has(message)) return this.body(status, message, this.i18n.t(message, locale));
    const generic = `http.${status}`;
    if (FRAMEWORK_DEFAULTS.test(message) && this.i18n.has(generic)) {
      return this.body(status, generic, this.i18n.t(generic, locale));
    }
    return this.body(status, generic, message);
  }

  private translateIssue(issue: ValidationIssue, locale: Locale): string {
    const leaf = issue.field.split('.').filter((p) => !/^\d+$/.test(p)).pop() ?? issue.field;
    const property = this.i18n.has(`field.${leaf}`) ? this.i18n.t(`field.${leaf}`, locale) : leaf;
    const code = this.i18n.has(issue.code) ? issue.code : 'validation.default';
    return this.i18n.t(code, locale, { property, ...issue.args });
  }

  private body(statusCode: number, code: string, message: string | string[]): ErrorBody {
    return { statusCode, error: HttpStatus[statusCode] ?? 'Error', code, message };
  }
}
