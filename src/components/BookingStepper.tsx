import { Check, X } from "lucide-react";
import { cn } from "@/components/ui/cn";

export const BOOKING_STEPS = [
  { step: 1, label: "Tìm chuyến" },
  { step: 2, label: "Chọn chỗ & Hành khách" },
  { step: 3, label: "Thanh toán" },
  { step: 4, label: "Xác nhận vé" },
] as const;

export function BookingStepper({
  currentStep,
  failed = false,
}: {
  currentStep: 1 | 2 | 3 | 4;
  failed?: boolean;
}) {
  return (
    <nav aria-label="Tiến trình đặt vé" className="w-full">
      <ol className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 shadow-[var(--shadow-card)] sm:px-6">
        {BOOKING_STEPS.map((item, idx) => {
          const isCompleted = item.step < currentStep || (currentStep === 4 && item.step === 4 && !failed);
          const isCurrent = item.step === currentStep && !isCompleted;
          const isFailed = failed && item.step === currentStep;
          const isLast = idx === BOOKING_STEPS.length - 1;

          return (
            <li key={item.step} className="flex flex-1 items-center last:flex-none">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors",
                    isFailed
                      ? "bg-danger text-danger-foreground"
                      : isCompleted
                        ? "bg-success text-success-foreground"
                        : isCurrent
                          ? "bg-accent text-white ring-4 ring-accent/20"
                          : "bg-surface-hover text-muted-foreground border border-border-strong",
                  )}
                >
                  {isFailed ? (
                    <X className="h-3.5 w-3.5" />
                  ) : isCompleted ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    item.step
                  )}
                </span>
                <span
                  className={cn(
                    "hidden text-xs font-semibold sm:inline",
                    isFailed
                      ? "text-danger"
                      : isCurrent || isCompleted
                        ? "text-foreground"
                        : "text-muted-foreground",
                  )}
                >
                  {item.label}
                </span>
              </div>
              {!isLast && (
                <div
                  className={cn(
                    "mx-2 h-0.5 flex-1 rounded-full sm:mx-3",
                    item.step < currentStep ? "bg-success" : "bg-border",
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
