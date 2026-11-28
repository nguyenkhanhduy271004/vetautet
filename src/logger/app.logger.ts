import winston from 'winston';
import { createLogstashTransport } from './logstash.transport.js';

export function createAppLogger(appName: string, logstashHost: string, logstashPort: number) {
  return winston.createLogger({
    level: 'debug',
    format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
    transports: [
      new winston.transports.Console({
        format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
      }),
      createLogstashTransport(logstashHost, logstashPort, appName),
    ],
  });
}
