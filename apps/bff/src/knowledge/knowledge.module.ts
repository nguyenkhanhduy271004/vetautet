import { Module } from '@nestjs/common';
import { GrpcModule } from '../grpc/grpc.module.js';
import { CatalogSyncService } from './catalog-sync.service.js';
import { EmbedderService } from './embedder.service.js';
import { ExtractorService } from './extractor.service.js';
import { KnowledgeAdminController } from './knowledge-admin.controller.js';
import { kgPoolProvider } from './knowledge.constants.js';
import { KnowledgeIngestService } from './knowledge-ingest.service.js';
import { KnowledgeJobsService } from './knowledge-jobs.service.js';
import { KnowledgeRepository } from './knowledge.repository.js';
import { KnowledgeService } from './knowledge.service.js';

@Module({
  imports: [GrpcModule],
  controllers: [KnowledgeAdminController],
  providers: [
    kgPoolProvider,
    KnowledgeRepository,
    EmbedderService,
    ExtractorService,
    KnowledgeIngestService,
    CatalogSyncService,
    KnowledgeJobsService,
    KnowledgeService,
  ],
  exports: [KnowledgeService],
})
export class KnowledgeModule {}
