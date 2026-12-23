import { Module } from '@nestjs/common';
import { GrpcModule } from '../grpc/grpc.module.js';
import { KnowledgeModule } from '../knowledge/knowledge.module.js';
import { ChatToolsService } from './chat-tools.service.js';
import { ChatController } from './chat.controller.js';
import { chatPoolProvider, ChatRepository } from './chat.repository.js';
import { ChatService } from './chat.service.js';
import { GuestChatLimitGuard } from './guest-chat-limit.guard.js';

@Module({
  imports: [GrpcModule, KnowledgeModule],
  controllers: [ChatController],
  providers: [chatPoolProvider, ChatRepository, ChatToolsService, ChatService, GuestChatLimitGuard],
})
export class ChatModule {}
