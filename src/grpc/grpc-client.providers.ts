import { GrpcOptions, Transport } from '@nestjs/microservices';
import { ORDER_PROTO_PATH } from './proto-path.util.js';

export const JAVA_ORDER_PACKAGE = 'JAVA_ORDER_PACKAGE';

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
