import type { User } from '../user/user.entity.js';

export interface AccountMessage {
  id: number;
  username: string;
  email: string;
  role: string;
  active: boolean;
  avatarPath: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserInfoMessage {
  id: number;
  username: string;
  email: string;
  role: string;
  found: boolean;
  active: boolean;
}

/** Never carries the password hash. */
export function toAccount(user: User): AccountMessage {
  return {
    id: user.id,
    username: user.username,
    email: user.email ?? '',
    role: user.role,
    active: user.isActive,
    avatarPath: user.avatarPath ?? '',
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export function toUserInfo(user: User): UserInfoMessage {
  return { id: user.id, username: user.username, email: user.email ?? '', role: user.role, found: true, active: user.isActive };
}

export function unknownUser(id: number): UserInfoMessage {
  return { id, username: '', email: '', role: '', found: false, active: false };
}
