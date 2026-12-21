import { Body, Controller, Delete, Get, Param, Post, Res } from '@nestjs/common';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import type { Response } from 'express';
import { CurrentUser, type AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { ChatService, type ChatStreamEvent } from './chat.service.js';

const V = { message: 'validation.default' };

export class SendChatMessageDto {
  @IsString(V)
  @IsNotEmpty(V)
  @MaxLength(2000, V)
  text: string;
}

/** The customer support chatbot. Every route needs a signed-in user; conversations are per user. */
@Controller('chat/conversations')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.chat.listConversations(user);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser) {
    return this.chat.createConversation(user);
  }

  @Get(':id/messages')
  history(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.chat.history(user, id);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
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
  async send(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: SendChatMessageDto,
    @Res() res: Response,
  ): Promise<void> {
    const closed = new AbortController();
    res.on('close', () => closed.abort());
    let started = false;
    const write = (event: ChatStreamEvent) => {
      if (res.writableEnded) return;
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
      write({ type: 'error', code: 'failed', message: 'Trợ lý đang gặp sự cố, vui lòng thử lại sau.' });
    }
    if (!res.writableEnded) res.end();
  }
}
