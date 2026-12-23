import { BadRequestException, ValidationError } from '@nestjs/common';
import type { ValidationArguments, ValidationOptions } from 'class-validator';

export interface ValidationIssue {
  /** Dotted path, e.g. 'passengers.0.passengerName' */
  field: string;
  code: string;
  args: Record<string, string | number>;
}

const ARGS_PREFIX = '__i18n__';

const stringify = (value: unknown): string | number => {
  if (Array.isArray(value)) return value.join(', ');
  if (value && typeof value === 'object') return Object.values(value).join(', ');
  return typeof value === 'number' ? value : String(value);
};

/**
 * Pass as the options of every class-validator decorator (`@MinLength(8, V)`): smuggles the
 * decorator arguments to the exception factory so the translation can say "at least 8".
 */
export const V: ValidationOptions = {
  message: (args: ValidationArguments) => ARGS_PREFIX + JSON.stringify(args.constraints ?? []),
};
export const VEach: ValidationOptions = { ...V, each: true };

function collect(errors: ValidationError[], parent: string, out: ValidationIssue[]) {
  for (const error of errors) {
    const field = parent ? `${parent}.${error.property}` : error.property;
    for (const [name, message] of Object.entries(error.constraints ?? {})) {
      const args: Record<string, string | number> = {};
      if (message.startsWith(ARGS_PREFIX)) {
        const constraints = JSON.parse(message.slice(ARGS_PREFIX.length)) as unknown[];
        constraints.forEach((c, i) => (args[`constraint${i + 1}`] = stringify(c)));
      }
      out.push({ field, code: `validation.${name}`, args });
    }
    if (error.children?.length) collect(error.children, field, out);
  }
}

/** ValidationPipe exceptionFactory: emits translatable issues instead of English sentences. */
export function validationExceptionFactory(errors: ValidationError[]) {
  const issues: ValidationIssue[] = [];
  collect(errors, '', issues);
  return new BadRequestException({ code: 'validation.failed', issues });
}
