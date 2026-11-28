import { ConsoleLogger } from "@nestjs/common";

export class MyLoggerDev extends ConsoleLogger {

    log(message: string, context?: string) {
        console.log(this.format('INFO', message, context));
    }

    error(message: string, context?: string) {
        console.error(this.format('ERROR', message, context));
    }

    warn(message: string, context?: string) {
        console.warn(this.format('WARN', message, context));
    }

    debug(message: string, context?: string) {
        console.debug(this.format('DEBUG', message, context));
    }

    verbose(message: string, context?: string) {
        console.log(this.format('VERBOSE', message, context));
    }

    fatal(message: string, context?: string) {
        console.log(this.format('FATAL', message, context));
    }

    trace(message: string, context?: string) {
        console.log(this.format('TRACE', message, context));
    }

    private format(level: string, message: string, context?: string) {
        return context ? `***${level}*** ${message} ${context}` : `***${level}*** ${message}`;
    }
    

}