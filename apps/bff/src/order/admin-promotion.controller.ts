import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseIntPipe, Patch, Post, Put } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Role } from '../auth/enums/role.enum.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import { PublishPromotionDto, SavePromotionDto } from './dto/promotion.dto.js';

/** Flash sales and special events (ADMIN only). Prices and rules live in the order service. */
@Roles(Role.ADMIN)
@Controller('admin/promotions')
export class AdminPromotionController {
  constructor(private readonly javaOrderClient: JavaOrderClientService) {}

  @Get()
  list() {
    return this.javaOrderClient.adminListPromotions();
  }

  // Declared before :id so "sellable-items" is never read as an id.
  @Get('sellable-items')
  sellableItems() {
    return this.javaOrderClient.adminListSellableItems();
  }

  @Get(':id')
  async get(@Param('id', ParseIntPipe) id: number) {
    const promotion = await this.javaOrderClient.adminGetPromotion(id);
    if (!promotion.id) {
      throw new NotFoundException('grpc.not_found');
    }
    return promotion;
  }

  @Post()
  create(@Body() dto: SavePromotionDto) {
    return this.save(0, dto);
  }

  @Put(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: SavePromotionDto) {
    return this.save(id, dto);
  }

  @Patch(':id/published')
  publish(@Param('id', ParseIntPipe) id: number, @Body() dto: PublishPromotionDto) {
    return this.javaOrderClient.adminPublishPromotion(id, dto.published);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.javaOrderClient.adminDeletePromotion(id);
  }

  private save(id: number, dto: SavePromotionDto) {
    return this.javaOrderClient.adminSavePromotion({ ...dto, id, description: dto.description ?? '', maxTickets: dto.maxTickets ?? 0 });
  }
}
