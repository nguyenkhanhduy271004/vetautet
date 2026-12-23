import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Put,
  ServiceUnavailableException,
} from '@nestjs/common';
import { IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Role } from '../auth/enums/role.enum.js';
import { chunkMarkdown } from './chunker.js';
import { CATALOG_SOURCE_ID } from './knowledge.constants.js';
import { KnowledgeJobsService } from './knowledge-jobs.service.js';
import { KnowledgeRepository } from './knowledge.repository.js';
import { KnowledgeService } from './knowledge.service.js';

const V = { message: 'validation.default' };

export class SavePolicyDto {
  /** Markdown with a "# Title" line and "## Section" headings; also what an uploaded .md file becomes. */
  @IsString(V)
  @IsNotEmpty(V)
  @MaxLength(200_000, V)
  content: string;
}

export class SearchKnowledgeDto {
  @IsString(V)
  @IsNotEmpty(V)
  @MaxLength(500, V)
  query: string;

  @IsOptional()
  @IsInt(V)
  @Min(1, V)
  @Max(10, V)
  limit?: number;
}

export class PolicyIdParam {
  @Matches(/^[a-z0-9][a-z0-9-]{0,62}$/, V)
  slug: string;
}

/** Admin page /admin/knowledge: manage the chatbot's sources, sync the ticket catalog, try retrieval. */
@Roles(Role.ADMIN)
@Controller('admin/knowledge')
export class KnowledgeAdminController {
  constructor(
    private readonly repository: KnowledgeRepository,
    private readonly jobs: KnowledgeJobsService,
    private readonly knowledge: KnowledgeService,
  ) {}

  @Get('sources')
  async list() {
    const sources = await this.repository.listSources();
    // The list leaves out the content; the detail call returns it.
    return { sources: sources.map(({ content, ...rest }) => ({ ...rest, size: content.length })), index: this.knowledge.stats };
  }

  @Get('sources/:id')
  async get(@Param('id') id: string) {
    const source = await this.repository.getSource(id);
    if (!source) throw new NotFoundException('knowledge.source_not_found');
    return source;
  }

  /** Create or replace a policy document (`policy:<slug>`) and queue its ingest. */
  @Put('policies/:slug')
  async savePolicy(@Param() { slug }: PolicyIdParam, @Body() dto: SavePolicyDto) {
    const id = `policy:${slug}`;
    const { title, chunks } = chunkMarkdown(id, dto.content);
    if (!chunks.length) throw new BadRequestException('knowledge.empty_document');
    const source = await this.repository.upsertSource(id, 'policy', title, dto.content);
    await this.jobs.enqueueIngest(id);
    return { ...source, chunks: chunks.length };
  }

  @Post('sources/:id/ingest')
  @HttpCode(202)
  async reingest(@Param('id') id: string) {
    if (id === CATALOG_SOURCE_ID) {
      await this.jobs.enqueueCatalogSync();
    } else {
      if (!(await this.repository.getSource(id))) throw new NotFoundException('knowledge.source_not_found');
      await this.jobs.enqueueIngest(id);
    }
    return { queued: true };
  }

  @Delete('sources/:id')
  async remove(@Param('id') id: string) {
    if (!(await this.repository.deleteSource(id))) throw new NotFoundException('knowledge.source_not_found');
    await this.knowledge.reload();
    return { deleted: true };
  }

  /** Pull stations, routes, trains, timetable, seat classes and prices from the ticket DB now. */
  @Post('catalog/sync')
  @HttpCode(202)
  async syncCatalog() {
    await this.jobs.enqueueCatalogSync();
    return { queued: true };
  }

  /** What the chatbot would retrieve for a question: chunks with scores, the entities hit, the facts. */
  @Post('search')
  @HttpCode(200)
  async search(@Body() dto: SearchKnowledgeDto) {
    if (!this.knowledge.ready) throw new ServiceUnavailableException('knowledge.not_ready');
    await this.knowledge.reload();
    return this.knowledge.search(dto.query, { limit: dto.limit ?? 4 });
  }
}
