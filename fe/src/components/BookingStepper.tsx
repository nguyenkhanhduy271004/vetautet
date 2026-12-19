"use client";

import { Check, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";

export const BOOKING_STEPS = [
  { step: 1, labelKey: "booking.stepper.search" },
  { step: 2, labelKey: "booking.stepper.seatsAndPassengers" },
  { step: 3, labelKey: "booking.stepper.payment" },
  { step: 4, labelKey: "booking.stepper.confirmation" },
] as const satisfies readonly { step: number; labelKey: MessageKey }[];

export function BookingStepper({
  currentStep,
  failed = false,
}: {
  currentStep: 1 | 2 | 3 | 4;
  failed?: boolean;
}) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("booking.stepper.aria")} className="w-full">
      <ol className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 sm:px-6">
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
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs transition-colors",
                    isFailed
                      ? "bg-danger text-danger-foreground"
                      : isCompleted
                        ? "bg-surface-hover text-foreground"
                        : isCurrent
                          ? "bg-foreground text-background"
                          : "border border-border-strong text-muted-foreground",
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
                    "hidden text-sm font-medium sm:inline",
                    isFailed
                      ? "text-danger"
                      : isCurrent || isCompleted
                        ? "text-foreground"
                        : "text-muted-foreground",
                  )}
                >
                  {t(item.labelKey)}
                </span>
              </div>
              {!isLast && (
                <div
                  className={cn(
                    "mx-2 h-px flex-1 sm:mx-4",
                    item.step < currentStep ? "bg-foreground/40" : "bg-border",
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
