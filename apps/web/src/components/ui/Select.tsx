"use client";

import type { SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "./cn";
import { fieldErrorId, useFieldError } from "./Form";

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export function Select({ className, children, ...props }: SelectProps) {
  const error = useFieldError(props.id);
  return (
    <div className="relative">
      <select
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error && props.id ? fieldErrorId(props.id) : undefined}
        className={cn(
          "h-10 w-full appearance-none rounded-lg border bg-surface px-3 pr-9 text-sm text-foreground transition-colors focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-50",
          error ? "border-danger!" : "border-border-strong focus:border-primary",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}
