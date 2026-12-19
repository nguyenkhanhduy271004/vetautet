export interface UserInfoWire {
  id: number;
  username: string;
  email: string;
  role: string;
  found: boolean;
  active: boolean;
}

export interface GetUserByIdRequestWire {
  userId: number;
}

export interface GetUsersByIdsRequestWire {
  userIds: number[];
}

export interface GetUsersByIdsResponseWire {
  users: UserInfoWire[];
}
