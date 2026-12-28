import { cn } from "@/components/ui/cn";

/**
 * The train drawing shared by the seat-class picker and the sale pages. The body takes the text
 * colour; `windows` and `wheels` are fill classes, so the windows can match what is behind them.
 */
interface ArtProps {
  className?: string;
  windows?: string;
  wheels?: string;
}

/** Sleepers have few wide windows, seat coaches many narrow ones. */
export function isSleeper(seatClass: string): boolean {
  return /nằm/i.test(seatClass);
}

export function Coach({ sleeper = false, className, windows = "fill-surface", wheels = "fill-muted-foreground" }: ArtProps & { sleeper?: boolean }) {
  return (
    <svg viewBox="0 0 104 46" className={cn("shrink-0", className)} aria-hidden="true">
      <path d="M8 2h88a7 7 0 0 1 7 7v23H1V9a7 7 0 0 1 7-7z" fill="currentColor" />
      {(sleeper ? [10, 40, 70] : [8, 27, 46, 65, 84]).map((x) => (
        <rect key={x} x={x} y={10} width={sleeper ? 24 : 12} height={10} rx={2} className={windows} />
      ))}
      <rect x={1} y={25} width={102} height={2.5} className={windows} opacity={0.55} />
      {[17, 30, 74, 87].map((x) => (
        <circle key={x} cx={x} cy={38} r={5} className={wheels} />
      ))}
    </svg>
  );
}

export function Locomotive({ className, windows = "fill-surface", wheels = "fill-muted-foreground" }: ArtProps) {
  return (
    <svg viewBox="0 0 72 46" className={cn("shrink-0", className)} aria-hidden="true">
      <path d="M1 2h42c14 0 24 12 28 24v6H1z" fill="currentColor" />
      <path d="M44 9c8 1 14 7 17 13H44z" className={windows} />
      <rect x={9} y={10} width={12} height={10} rx={2} className={windows} />
      <rect x={26} y={10} width={12} height={10} rx={2} className={windows} />
      {[14, 27, 49, 61].map((x) => (
        <circle key={x} cx={x} cy={38} r={5} className={wheels} />
      ))}
    </svg>
  );
}
