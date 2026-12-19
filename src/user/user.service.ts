import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { AppException } from '../i18n/app.exception.js';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { RegisterUserDto } from '../auth/dto/register-user.dto.js';
import { Role } from '../auth/enums/role.enum.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { User } from './entities/user.entity.js';

@Injectable()
export class UserService {

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(registerUserDto: RegisterUserDto): Promise<User> {
    const existing = await this.userRepository.findOne({
      where: { username: registerUserDto.username },
    });
    if (existing) {
      throw new AppException(HttpStatus.BAD_REQUEST, 'user.username_taken', { username: registerUserDto.username });
    }

    const hashedPassword = await bcrypt.hash(registerUserDto.password, 10);
    return this.userRepository.save(
      this.userRepository.create({
        username: registerUserDto.username,
        email: registerUserDto.email,
        password: hashedPassword,
        role: Role.USER,
        isActive: true,
      }),
    );
  }

  findByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { username } });
  }

  async findById(id: number): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('user.not_found');
    }
    return user;
  }

  verifyPassword(user: User, plainPassword: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, user.password);
  }

  async updateProfile(id: number, dto: UpdateProfileDto): Promise<User> {
    const user = await this.findById(id);
    if (dto.email !== undefined) {
      user.email = dto.email;
    }
    return this.userRepository.save(user);
  }

  async updateAvatar(id: number, avatarPath: string): Promise<User> {
    const user = await this.findById(id);
    user.avatarPath = avatarPath;
    return this.userRepository.save(user);
  }

  findAll(): Promise<User[]> {
    return this.userRepository.find({ order: { id: 'ASC' } });
  }

  async updateRole(id: number, role: Role): Promise<User> {
    const user = await this.findById(id);
    user.role = role;
    return this.userRepository.save(user);
  }

  async updateActive(id: number, isActive: boolean): Promise<User> {
    const user = await this.findById(id);
    user.isActive = isActive;
    return this.userRepository.save(user);
  }
}
