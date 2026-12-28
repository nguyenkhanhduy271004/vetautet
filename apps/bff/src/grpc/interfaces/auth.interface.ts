import type { Metadata } from '@grpc/grpc-js';
import type { Observable } from 'rxjs';

export interface AccountWire {
  id: number;
  username: string;
  email: string;
  role: string;
  active: boolean;
  avatarPath: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionWire {
  accessToken: string;
  refreshToken: string;
  user: AccountWire;
}

/** All empty when there is nobody to mail. */
export interface PasswordResetTicketWire {
  token: string;
  username: string;
  email: string;
  validMinutes: number;
}

export interface UserInfoWire {
  id: number;
  username: string;
  email: string;
  role: string;
  found: boolean;
  active: boolean;
}

export interface AuthServiceClient {
  register(request: { username: string; password: string; email: string }): Observable<SessionWire>;
  login(request: { username: string; password: string }): Observable<SessionWire>;
  refresh(request: { refreshToken: string }): Observable<SessionWire>;
  logout(request: { refreshToken: string }): Observable<unknown>;
  requestPasswordReset(request: { username: string }, metadata: Metadata): Observable<PasswordResetTicketWire>;
  resetPassword(request: { token: string; newPassword: string }): Observable<unknown>;
  changePassword(request: { userId: number; currentPassword: string; newPassword: string }): Observable<SessionWire>;
}

export interface AuthUserServiceClient {
  getUsersByIds(request: { userIds: number[] }): Observable<{ users: UserInfoWire[] }>;
  getUserByUsername(request: { username: string }): Observable<UserInfoWire>;
  getAccount(request: { userId: number }): Observable<AccountWire>;
  updateEmail(request: { userId: number; email: string }): Observable<AccountWire>;
  updateAvatar(request: { userId: number; avatarPath: string }): Observable<AccountWire>;
  adminListAccounts(request: object, metadata: Metadata): Observable<{ accounts: AccountWire[] }>;
  adminUpdateRole(request: { userId: number; role: string }, metadata: Metadata): Observable<AccountWire>;
  adminUpdateActive(request: { userId: number; active: boolean }, metadata: Metadata): Observable<AccountWire>;
}
