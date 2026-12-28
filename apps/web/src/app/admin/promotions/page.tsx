"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, TicketPercent } from "lucide-react";
import { AdminHeader } from "@/components/AdminHeader";
import { PhaseBadge } from "@/components/admin/PhaseBadge";
import { ErrorBanner } from "@/components/ErrorBanner";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/components/ui/Table";
import { useApi } from "@/hooks/use-api";
import { useI18n } from "@/i18n/i18n-provider";
import { useFormat } from "@/i18n/use-format";
import { promotionPhase, type PromotionPhase } from "@/lib/promotion";
import type { Promotion } from "@/types/api";

const ORDER: PromotionPhase[] = ["running", "scheduled", "draft", "ended"];

export default function AdminPromotionsPage() {
  const router = useRouter();
  const { t } = useI18n();
  const { formatDate } = useFormat();
  const { data, error } = useApi<{ promotions: Promotion[] }>("/admin/promotions");
  // What is live matters most; within a phase the back end's order (latest start first) is kept.
  const promotions = data?.promotions.toSorted((a, b) => ORDER.indexOf(promotionPhase(a)) - ORDER.indexOf(promotionPhase(b)));

  const create = (
    <Link href="/admin/promotions/new" className={buttonClasses("primary")}>
      <Plus className="h-4 w-4" />
      {t("admin.promotions.create")}
    </Link>
  );

  return (
    <div className="mx-auto w-full max-w-[84rem] px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader title={t("admin.promotions.title")} description={t("admin.promotions.description")} actions={create} />
      <ErrorBanner message={error} />
      {!promotions && !error && <Skeleton className="h-72 rounded-xl" />}
      {promotions?.length === 0 && (
        <EmptyState icon={TicketPercent} title={t("admin.promotions.empty")} description={t("admin.promotions.emptyHint")} action={create} />
      )}
      {promotions && promotions.length > 0 && (
        <TableContainer>
          <Table className="min-w-[760px]">
            <TableHead>
              <tr>
                <Th>{t("admin.promotions.fields.name")}</Th>
                <Th>{t("admin.promotions.fields.window")}</Th>
                <Th className="text-right">{t("admin.promotions.fields.discount")}</Th>
                <Th className="text-right">{t("admin.promotions.fields.items")}</Th>
                <Th className="text-right">{t("admin.promotions.fields.sold")}</Th>
                <Th>{t("admin.promotions.fields.phase")}</Th>
              </tr>
            </TableHead>
            <TableBody>
              {promotions.map((p) => (
                <TableRow key={p.id} onClick={() => router.push(`/admin/promotions/${p.id}`)} className="cursor-pointer">
                  <Td>
                    <Link href={`/admin/promotions/${p.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-primary hover:underline">
                      {p.name}
                    </Link>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{t(`admin.promotions.kind.${p.kind}`)}</span>
                  </Td>
                  <Td className="tabular-nums">
                    {formatDate(p.startsAt)}
                    <span className="mt-0.5 block text-xs text-muted-foreground">{t("admin.promotions.until", { time: formatDate(p.endsAt) })}</span>
                  </Td>
                  <Td className="text-right tabular-nums">{p.discountPercent > 0 ? `-${p.discountPercent}%` : "-"}</Td>
                  <Td className="text-right tabular-nums">{p.itemCount || "-"}</Td>
                  <Td className="text-right tabular-nums">{p.maxTickets > 0 ? `${p.ticketsSold}/${p.maxTickets}` : "-"}</Td>
                  <Td>
                    <PhaseBadge promotion={p} />
                  </Td>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </div>
  );
}
