import { createConnection } from 'node:net';
import winston from 'winston';

// Mirrors the Java side (logback-spring.xml's LogstashTcpSocketAppender): newline-delimited JSON
// over a plain TCP socket to Logstash's json_lines input on port 5044. A connection failure must
// never crash the app - logs still reach the console transport either way.
export function createLogstashTransport(host: string, port: number, app: string) {
  const socket = createConnection({ host, port });
  socket.on('error', () => {
    // swallowed on purpose: Logstash being down must not take the app down with it.
  });

  return new winston.transports.Stream({
    stream: socket,
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.printf((info) => JSON.stringify({ app, ...info })),
    ),
  });
}
