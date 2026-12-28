"use client";

import type { InputHTMLAttributes } from "react";
import { cn } from "./cn";
import { fieldErrorId, useFieldError } from "./Form";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export function Input({ className, invalid, ...props }: InputProps) {
  const error = useFieldError(props.id);
  const wrong = invalid || Boolean(error);
  return (
    <input
      aria-invalid={wrong || undefined}
      aria-describedby={error && props.id ? fieldErrorId(props.id) : undefined}
      className={cn(
        "h-10 w-full rounded-lg border bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-50",
        wrong ? "border-danger!" : "border-border-strong focus:border-primary",
        className,
      )}
      {...props}
    />
  );
}
