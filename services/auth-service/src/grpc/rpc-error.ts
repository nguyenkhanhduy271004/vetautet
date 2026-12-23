import { status } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';

/** A failed call. `key` is a translation key; the BFF turns it into text in the caller's language. */
export function rpcError(code: status, key: string): RpcException {
  return new RpcException({ code, message: key });
}
