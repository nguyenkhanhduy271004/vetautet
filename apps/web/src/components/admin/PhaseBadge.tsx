"use client";

import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { useI18n } from "@/i18n/i18n-provider";
import { promotionPhase, type PromotionPhase } from "@/lib/promotion";
import type { Promotion } from "@/types/api";

const TONES: Record<PromotionPhase, BadgeVariant> = { running: "success", scheduled: "warning", draft: "neutral", ended: "neutral" };

export function PhaseBadge({ promotion }: { promotion: Promotion }) {
  const { t } = useI18n();
  const phase = promotionPhase(promotion);
  return <Badge variant={TONES[phase]}>{t(`admin.promotions.phase.${phase}`)}</Badge>;
}
