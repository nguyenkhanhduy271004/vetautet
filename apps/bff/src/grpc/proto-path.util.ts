import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = dirname(fileURLToPath(import.meta.url));

export const ORDER_PROTO_PATH = join(currentDir, 'proto', 'order.proto');
export const AUTH_PROTO_PATH = join(currentDir, 'proto', 'auth.proto');
