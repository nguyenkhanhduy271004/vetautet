import type { HTMLAttributes } from "react";
import { cn } from "./cn";

export type BadgeVariant =
  | "primary"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "neutral";

const variants: Record<BadgeVariant, string> = {
  primary: "bg-surface-hover text-foreground",
  accent: "bg-accent-light text-accent-hover",
  success: "bg-success-light text-success",
  warning: "bg-warning-light text-warning",
  danger: "bg-danger-light text-danger",
  info: "bg-surface-hover text-muted-foreground",
  neutral: "bg-surface-hover text-muted-foreground",
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ variant = "neutral", className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

/** Maps order / saga status strings to a badge color so the same status always reads the same way. */
export function statusBadgeVariant(status: string | null | undefined): BadgeVariant {
  switch ((status ?? "").toUpperCase()) {
    case "COMPLETED":
    case "ACTIVE":
    case "PAID":
    case "SUCCESS":
    case "SUCCEEDED":
      return "success";
    case "CANCELLED":
    case "CANCELED":
    case "EXPIRED":
    case "FAILED":
    case "INACTIVE":
      return "danger";
    case "CREATED":
    case "PENDING":
    case "PROCESSING":
    case "IN_PROGRESS":
      return "warning";
    case "ADMIN":
      return "primary";
    default:
      return "neutral";
  }
}
