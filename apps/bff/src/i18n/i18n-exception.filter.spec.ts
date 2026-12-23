import { BadRequestException, HttpStatus, NotFoundException, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { IsEmail, IsNotEmpty, MinLength } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { AppException } from './app.exception.js';
import { I18nExceptionFilter } from './i18n-exception.filter.js';
import { I18nService } from './i18n.service.js';
import { resolveLocale } from './locale.util.js';
import { V, validationExceptionFactory } from './validation.js';

const i18n = new I18nService({} as never); // seed-only cache, no DB

function run(exception: unknown, headers: Record<string, string> = {}, query: Record<string, string> = {}) {
  let status = 0;
  let body: any;
  const res = {
    headersSent: false,
    status(s: number) { status = s; return this; },
    json(b: unknown) { body = b; },
  };
  const host = {
    switchToHttp: () => ({ getRequest: () => ({ headers, query, method: 'GET', url: '/x' }), getResponse: () => res }),
  };
  new I18nExceptionFilter(i18n).catch(exception, host as never);
  return { status, body };
}

class Dto {
  @IsNotEmpty(V) username: string;
  @MinLength(8, V) password: string;
  @IsEmail({}, V) email: string;
}

describe('resolveLocale', () => {
  it('prefers ?lang, then X-Lang, then Accept-Language by q, else vi', () => {
    expect(resolveLocale({ headers: {}, query: { lang: 'en' } } as never)).toBe('en');
    expect(resolveLocale({ headers: { 'x-lang': 'en' }, query: {} } as never)).toBe('en');
    expect(resolveLocale({ headers: { 'accept-language': 'fr-FR,en-US;q=0.8,vi;q=0.5' }, query: {} } as never)).toBe('en');
    expect(resolveLocale({ headers: { 'accept-language': 'fr' }, query: {} } as never)).toBe('vi');
  });
});

describe('I18nExceptionFilter', () => {
  it('translates a key thrown in a built-in exception', () => {
    const vi = run(new UnauthorizedException('auth.invalid_credentials'));
    const en = run(new UnauthorizedException('auth.invalid_credentials'), { 'accept-language': 'en' });
    expect(vi).toMatchObject({ status: 401, body: { code: 'auth.invalid_credentials', message: 'Tên đăng nhập hoặc mật khẩu không đúng' } });
    expect(en.body.message).toBe('Invalid username or password');
  });

  it('fills placeholders from AppException args', () => {
    const { body } = run(new AppException(HttpStatus.BAD_REQUEST, 'user.username_taken', { username: 'bob' }), {}, { lang: 'en' });
    expect(body.message).toBe('Username "bob" is already taken');
  });

  it('maps framework default messages to http.<status>', () => {
    expect(run(new UnauthorizedException(), { 'accept-language': 'en' }).body).toMatchObject({ code: 'http.401', message: 'You need to sign in to continue' });
    expect(run(new NotFoundException('Cannot GET /nope')).body.code).toBe('http.404');
  });

  it('passes unknown plain-text messages through', () => {
    expect(run(new BadRequestException('Some custom text')).body.message).toBe('Some custom text');
  });

  it('maps gRPC errors and unknown errors', () => {
    expect(run({ code: 14, details: 'conn refused' }, { 'accept-language': 'en' })).toMatchObject({ status: 503, body: { code: 'grpc.unavailable' } });
    expect(run(new Error('boom'))).toMatchObject({ status: 500, body: { code: 'http.500' } });
  });

  it('translates validation errors with field labels and constraint values', async () => {
    const pipe = new ValidationPipe({ exceptionFactory: validationExceptionFactory });
    const err = await pipe
      .transform({ username: '', password: 'short', email: 'nope' }, { type: 'body', metatype: Dto })
      .catch((e: unknown) => e);
    const { status, body } = run(err, { 'accept-language': 'en' });
    expect(status).toBe(400);
    expect(body.code).toBe('validation.failed');
    expect(body.message).toEqual([
      'Username is required',
      'Password must be at least 8 characters',
      'Email must be a valid email',
    ]);
    expect(run(err).body.message[1]).toBe('Mật khẩu phải có ít nhất 8 ký tự');
  });
});
