import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Role } from '../auth/enums/role.enum.js';
import { UpdateActiveDto } from './dto/update-active.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';
import { UserService } from './user.service.js';

// The stored extension comes from this whitelist, never from the client's file name, so an
// uploaded .html/.svg can't end up served from /uploads as an executable document.
const AVATAR_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

@Controller()
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('users/me')
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.userService.findById(user.sub);
  }

  @Patch('users/me')
  updateMe(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto) {
    return this.userService.updateProfile(user.sub, dto);
  }

  @Post('users/me/avatar')
  @UseInterceptors(
    FileInterceptor('avatar', {
      storage: diskStorage({
        destination: './uploads/avatar',
        filename: (_req, file, callback) => {
          const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
          callback(null, `${uniqueSuffix}${AVATAR_EXTENSIONS[file.mimetype]}`);
        },
      }),
      fileFilter: (_req, file, callback) => {
        if (AVATAR_EXTENSIONS[file.mimetype]) callback(null, true);
        else callback(new BadRequestException('user.avatar_invalid_type'), false);
      },
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async uploadAvatar(@CurrentUser() user: AuthenticatedUser, @UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('user.avatar_required');
    return this.userService.updateAvatar(user.sub, `/uploads/avatar/${file.filename}`);
  }

  @Roles(Role.ADMIN)
  @Get('users')
  findAll() {
    return this.userService.findAll();
  }

  @Roles(Role.ADMIN)
  @Patch('users/:id/role')
  updateRole(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateRoleDto) {
    return this.userService.updateRole(id, dto.role);
  }

  @Roles(Role.ADMIN)
  @Patch('users/:id/active')
  updateActive(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateActiveDto) {
    return this.userService.updateActive(id, dto.isActive);
  }
}
