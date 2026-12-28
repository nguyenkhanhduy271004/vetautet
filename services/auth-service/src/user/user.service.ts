import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcrypt';
import { In, QueryFailedError, Repository } from 'typeorm';
import { rpcError } from '../grpc/rpc-error.js';
import { Role } from './role.enum.js';
import { User } from './user.entity.js';

const MIN_PASSWORD_LENGTH = 8;

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  async create(username: string, password: string, email: string | null): Promise<User> {
    // The BFF already explains each field to the user; this only keeps a bad row out.
    if (!username) throw rpcError(status.INVALID_ARGUMENT, 'grpc.invalid_argument');
    this.assertPassword(password);
    if (await this.findByUsername(username)) throw usernameTaken();
    const user = this.users.create({
      username,
      email,
      password: await bcrypt.hash(password, 10),
      role: Role.USER,
      isActive: true,
    });
    try {
      return await this.users.save(user);
    } catch (err) {
      // Two sign-ups with the same name at once: the unique index decides.
      if (err instanceof QueryFailedError && (err.driverError as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw usernameTaken();
      }
      throw err;
    }
  }

  findByUsername(username: string): Promise<User | null> {
    return this.users.findOne({ where: { username } });
  }

  async findById(id: number): Promise<User> {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw rpcError(status.NOT_FOUND, 'user.not_found');
    return user;
  }

  /** The accounts that exist among `ids`. */
  findByIds(ids: number[]): Promise<User[]> {
    return this.users.find({ where: { id: In([...new Set(ids)]) } });
  }

  findAll(): Promise<User[]> {
    return this.users.find({ order: { id: 'ASC' } });
  }

  verifyPassword(user: User, plainPassword: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, user.password);
  }

  assertPassword(password: string): void {
    if (password.length < MIN_PASSWORD_LENGTH) throw rpcError(status.INVALID_ARGUMENT, 'grpc.invalid_argument');
  }

  async setPassword(user: User, password: string): Promise<void> {
    this.assertPassword(password);
    user.password = await bcrypt.hash(password, 10);
    await this.users.save(user);
  }

  async update(id: number, changes: Partial<Pick<User, 'email' | 'avatarPath' | 'role' | 'isActive'>>): Promise<User> {
    const user = await this.findById(id);
    return this.users.save(Object.assign(user, changes));
  }
}

function usernameTaken() {
  return rpcError(status.ALREADY_EXISTS, 'user.username_taken');
}
