import { Body, Controller, Delete, Get, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import { CurrentUser, type AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { OptionalAuth } from '../auth/decorators/optional-auth.decorator.js';
import { I18nService } from '../i18n/i18n.service.js';
import { resolveLocale } from '../i18n/locale.util.js';
import { ChatService, type ChatStreamEvent } from './chat.service.js';
import { GuestChatLimitGuard } from './guest-chat-limit.guard.js';

const V = { message: 'validation.default' };

export class SendChatMessageDto {
  @IsString(V)
  @IsNotEmpty(V)
  @MaxLength(2000, V)
  text: string;
}

/**
 * The customer support chatbot. No sign-in needed: a guest's conversation is reached by its random id
 * alone, a signed-in user's only by that user.
 */
@OptionalAuth()
@Controller('chat/conversations')
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly i18n: I18nService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser | undefined) {
    return this.chat.listConversations(user);
  }

  @Post()
  @UseGuards(GuestChatLimitGuard)
  create(@CurrentUser() user: AuthenticatedUser | undefined) {
    return this.chat.createConversation(user);
  }

  @Get(':id/messages')
  history(@CurrentUser() user: AuthenticatedUser | undefined, @Param('id') id: string) {
    return this.chat.history(user, id);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthenticatedUser | undefined, @Param('id') id: string) {
    await this.chat.deleteConversation(user, id);
    return { deleted: true };
  }

  /**
   * Sends a question and streams the answer back as Server-Sent Events on this POST response
   * (read it with fetch; EventSource cannot POST). Events: `delta` (text as it is written),
   * `message` (a finished reply, replaces its deltas), `tool` (a lookup started/finished), then
   * `done` or `error`.
   */
  @Post(':id/messages')
  @UseGuards(GuestChatLimitGuard)
  async send(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('id') id: string,
    @Body() dto: SendChatMessageDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const closed = new AbortController();
    res.on('close', () => closed.abort());
    const locale = resolveLocale(req);
    let started = false;
    const write = (event: ChatStreamEvent) => {
      if (res.writableEnded) return;
      if (event.type === 'error') event = { ...event, message: this.i18n.t(event.message, locale) };
      if (!started) {
        started = true;
        res.status(200).set({
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.flushHeaders();
      }
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    };

    try {
      await this.chat.runTurn(user, id, dto.text.trim(), write, closed.signal);
    } catch (err) {
      // Nothing streamed yet: a normal HTTP error (404, 409, 503...) through the exception filters.
      if (!started) throw err;
      write({ type: 'error', code: 'failed', message: 'chat.error.failed' });
    }
    if (!res.writableEnded) res.end();
  }
}
