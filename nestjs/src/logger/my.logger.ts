import { LoggerService } from "@nestjs/common";
import { createLogger, Logger, format, transports } from "winston";
import dayjs from "dayjs";
import chalk from "chalk";

const levels = {
  fatal: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
  verbose: 5,
  trace: 6,
};

const levelColor: Record<string, (text: string) => string> = {
  fatal: chalk.bgRed.white,
  error: chalk.red,
  warn: chalk.yellow,
  info: chalk.green,
  debug: chalk.blue,
  verbose: chalk.cyan,
  trace: chalk.gray,
};

export class MyLogger implements LoggerService {

  private logger: Logger;

  constructor() {
    this.logger = createLogger({
      levels,
      level: "trace",
      transports: [
        new transports.Console({
          format: format.printf((info) => {
            const context = typeof info.context === "string" ? info.context : "";
            const message = String(info.message ?? "");
            const level = String(info.level);
            const stack = typeof info.stack === "string" ? info.stack : "";
            const paint = levelColor[level] ?? chalk.white;
            const line = [
              chalk.green("[NEST]"),
              context ? chalk.yellow(`[${context}]`) : "",
              message,
              paint(`[${level.toUpperCase()}]`),
              chalk.dim(dayjs().format("YYYY-MM-DD HH:mm:ss")),
            ].filter(Boolean).join(" ");
            return stack ? `${line}\n${stack}` : line;
          }),
        }),
      ],
    });
  }

  log(message: unknown, context?: string) {
    this.write("info", message, context);
  }

  error(message: unknown, stackOrContext?: string, context?: string) {
    if (context) {
      this.write("error", message, context, stackOrContext);
      return;
    }
    this.write("error", message, stackOrContext);
  }

  warn(message: unknown, context?: string) {
    this.write("warn", message, context);
  }

  debug(message: unknown, context?: string) {
    this.write("debug", message, context);
  }

  verbose(message: unknown, context?: string) {
    this.write("verbose", message, context);
  }

  fatal(message: unknown, context?: string) {
    this.write("fatal", message, context);
  }

  trace(message: unknown, context?: string) {
    this.write("trace", message, context);
  }

  private write(level: string, message: unknown, context?: string, stack?: string) {
    this.logger.log(level, this.toText(message), { context, stack });
  }

  private toText(message: unknown) {
    if (typeof message === "string") {
      return message;
    }
    try {
      return JSON.stringify(message);
    } catch {
      return String(message);
    }
  }
}
