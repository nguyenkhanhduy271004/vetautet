import { cn } from "@/components/ui/cn";

/**
 * The brand mark: a train ticket (the notched square) with a train on it, an apricot blossom for its headlight.
 * Same drawing as app/icon.svg and the mobile app icon; its colours are fixed so it reads the same on any theme.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-8 w-8 shrink-0", className)} aria-hidden="true">
      <path d="M14 2h36a12 12 0 0 1 12 12v21a5 5 0 0 0 0 10v5a12 12 0 0 1-12 12H14A12 12 0 0 1 2 50v-5a5 5 0 0 0 0-10V14A12 12 0 0 1 14 2Z" fill="#003c71" />
      <path d="M15 43V25c0-9 6-13 17-13s17 4 17 13v18a5 5 0 0 1-5 5H20a5 5 0 0 1-5-5Z" fill="#fff" />
      <path d="M20 27v-2.5c0-5 3.5-7.5 12-7.5s12 2.5 12 7.5V27a2 2 0 0 1-2 2H22a2 2 0 0 1-2-2Z" fill="#003c71" />
      <g fill="#f5b301">
        <circle cx="32" cy="35.1" r="2.9" />
        <circle cx="35.14" cy="37.38" r="2.9" />
        <circle cx="33.94" cy="41.07" r="2.9" />
        <circle cx="30.06" cy="41.07" r="2.9" />
        <circle cx="28.86" cy="37.38" r="2.9" />
      </g>
      <circle cx="32" cy="38.4" r="1.7" fill="#c2410c" />
      <path d="M20.5 38.4h3.5M40 38.4h3.5" stroke="#003c71" strokeWidth="2.5" strokeLinecap="round" />
      <path d="m23 51.5-3 5M41 51.5l3 5" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Mark and name. `compact` keeps only the mark on phones. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span className={cn("text-base font-semibold text-foreground", compact && "hidden sm:inline")}>
        vetautet<span className="text-muted-foreground">.vn</span>
      </span>
    </span>
  );
}
