import { GrpcOptions, Transport } from '@nestjs/microservices';
import { AUTH_PROTO_PATH, ORDER_PROTO_PATH } from './proto-path.util.js';

export const JAVA_ORDER_PACKAGE = 'JAVA_ORDER_PACKAGE';
export const AUTH_PACKAGE = 'AUTH_PACKAGE';

export function javaOrderClientOptions(url: string): GrpcOptions {
  return {
    transport: Transport.GRPC,
    options: {
      package: 'vetautet.order',
      protoPath: ORDER_PROTO_PATH,
      url,
      // Without this, proto-loader represents every int64 field (id, activityId, priceOriginal,
      // ...) as a {low, high, unsigned} Long object instead of a plain JS number.
      loader: { longs: Number, defaults: true },
    },
  };
}

export function authClientOptions(url: string): GrpcOptions {
  return {
    transport: Transport.GRPC,
    options: {
      package: 'vetautet.auth',
      protoPath: AUTH_PROTO_PATH,
      url,
      loader: { longs: Number, defaults: true },
      // The account list goes over in one answer; gRPC's own limit (4 MB) is about 25,000 accounts.
      maxReceiveMessageLength: 32 * 1024 * 1024,
      // Otherwise the wait between attempts grows to 2 minutes, and nobody can sign in for that long
      // after auth-service is back.
      channelOptions: { 'grpc.max_reconnect_backoff_ms': 5000 },
    },
  };
}
