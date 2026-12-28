"use client";

import { useState } from "react";
import { GitBranch } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import type { SagaLookupResponse, SagaStockResponse, SimpleMessageResponse } from "@/types/api";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { AdminHeader } from "@/components/AdminHeader";
import { useFormat } from "@/i18n/use-format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Form } from "@/components/ui/Form";
import { Input } from "@/components/ui/Input";
import { Badge, statusBadgeVariant } from "@/components/ui/Badge";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";

const sagaStatusKeys: Record<string, MessageKey> = {
  RUNNING: "admin.saga.status.RUNNING",
  COMPLETED: "admin.saga.status.COMPLETED",
  COMPENSATING: "admin.saga.status.COMPENSATING",
  COMPENSATED: "admin.saga.status.COMPENSATED",
  FAILED: "admin.saga.status.FAILED",
};

export default function AdminSagaPage() {
  const { role, isLoading: authLoading } = useAuth();
  const { t } = useI18n();
  const { formatDate } = useFormat();

  const [orderNumber, setOrderNumber] = useState("");
  const [sagaResult, setSagaResult] = useState<SagaLookupResponse | null>(null);
  const [sagaError, setSagaError] = useState<string | null>(null);
  const [sagaLoading, setSagaLoading] = useState(false);

  const [ticketItemId, setTicketItemId] = useState("");
  const [stockResult, setStockResult] = useState<SagaStockResponse | null>(null);
  const [stockError, setStockError] = useState<string | null>(null);
  const [stockLoading, setStockLoading] = useState(false);

  const [ensureMessage, setEnsureMessage] = useState<string | null>(null);
  const [ensureError, setEnsureError] = useState<string | null>(null);
  const [ensureLoading, setEnsureLoading] = useState(false);

  const lookupSaga = async (e: React.FormEvent) => {
    e.preventDefault();
    setSagaError(null);
    setSagaResult(null);
    setSagaLoading(true);
    try {
      const data = await apiGet<SagaLookupResponse>(`/admin/saga/${orderNumber}`);
      setSagaResult(data);
    } catch (err) {
      setSagaError(getErrorMessage(err));
    } finally {
      setSagaLoading(false);
    }
  };

  const lookupStock = async (e: React.FormEvent) => {
    e.preventDefault();
    setStockError(null);
    setStockResult(null);
    setStockLoading(true);
    try {
      const data = await apiGet<SagaStockResponse>(`/admin/saga/stock/${ticketItemId}`);
      setStockResult(data);
    } catch (err) {
      setStockError(getErrorMessage(err));
    } finally {
      setStockLoading(false);
    }
  };

  const ensurePartitions = async () => {
    setEnsureError(null);
    setEnsureMessage(null);
    setEnsureLoading(true);
    try {
      const data = await apiPost<SimpleMessageResponse>("/admin/saga/partitions/ensure");
      setEnsureMessage(data.message);
    } catch (err) {
      setEnsureError(getErrorMessage(err));
    } finally {
      setEnsureLoading(false);
    }
  };

  if (authLoading) return <Spinner label={t("common.loadingAdmin")} />;
  if (role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ErrorBanner message={t("common.adminOnly")} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[84rem] px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader
        title={t("admin.saga.title")}
        description={t("admin.saga.description")}
        icon={GitBranch}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t("admin.saga.lookupTitle")}</CardTitle>
          </CardHeader>
          <Form onSubmit={lookupSaga}>
            <CardContent className="flex flex-col gap-3 p-5">
              <ErrorBanner message={sagaError} />
              <Field id="saga-order" label={t("admin.saga.fields.orderNumber")} required>
                <div className="flex gap-2">
                  <Input
                    id="saga-order"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder={t("admin.saga.orderPlaceholder")}
                    required
                    className="flex-1 font-mono"
                  />
                  <Button type="submit" loading={sagaLoading}>
                    {sagaLoading ? t("admin.saga.lookingUp") : t("admin.saga.lookup")}
                  </Button>
                </div>
              </Field>
              {sagaResult && (
                <div className="rounded-xl border border-border bg-surface-muted p-4 text-sm">
                  {sagaResult.found ? (
                    <dl className="grid grid-cols-2 gap-y-2">
                      <dt className="text-muted-foreground">{t("admin.saga.fields.sagaId")}</dt>
                      <dd className="font-mono text-xs font-semibold">{sagaResult.sagaId}</dd>
                      <dt className="text-muted-foreground">{t("admin.saga.fields.orderNumber")}</dt>
                      <dd className="font-mono text-xs font-semibold">{sagaResult.orderNumber}</dd>
                      <dt className="text-muted-foreground">{t("admin.saga.fields.step")}</dt>
                      <dd className="font-mono text-xs">{sagaResult.step}</dd>
                      <dt className="text-muted-foreground">{t("admin.saga.fields.status")}</dt>
                      <dd>
                        <Badge variant={statusBadgeVariant(sagaResult.status)}>
                          {sagaStatusKeys[sagaResult.status] ? t(sagaStatusKeys[sagaResult.status]) : sagaResult.status}
                        </Badge>
                      </dd>
                      <dt className="text-muted-foreground">{t("admin.saga.fields.version")}</dt>
                      <dd className="font-mono text-xs">{sagaResult.version}</dd>
                      <dt className="text-muted-foreground">{t("admin.saga.fields.lastError")}</dt>
                      <dd className="text-xs">{sagaResult.lastError || "-"}</dd>
                      <dt className="text-muted-foreground">{t("admin.saga.fields.updatedAt")}</dt>
                      <dd className="text-xs">{formatDate(sagaResult.updatedAt)}</dd>
                    </dl>
                  ) : (
                    <p className="text-muted-foreground">{t("admin.saga.notFound")}</p>
                  )}
                </div>
              )}
            </CardContent>
          </Form>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t("admin.saga.stockTitle")}</CardTitle>
          </CardHeader>
          <Form onSubmit={lookupStock}>
            <CardContent className="flex flex-col gap-3 p-5">
              <ErrorBanner message={stockError} />
              <Field id="saga-ticket-item" label={t("admin.saga.fields.ticketItemId")} required>
                <div className="flex gap-2">
                  <Input
                    id="saga-ticket-item"
                    value={ticketItemId}
                    onChange={(e) => setTicketItemId(e.target.value)}
                    placeholder={t("admin.saga.ticketPlaceholder")}
                    required
                    className="flex-1 font-mono"
                  />
                  <Button type="submit" loading={stockLoading}>
                    {stockLoading ? t("admin.saga.checking") : t("admin.saga.check")}
                  </Button>
                </div>
              </Field>
              {stockResult && (
                <div className="rounded-xl border border-border bg-surface-muted p-4 text-sm">
                  <dl className="grid grid-cols-2 gap-y-2">
                    <dt className="text-muted-foreground">{t("admin.saga.fields.ticketItemId")}</dt>
                    <dd className="font-mono font-semibold">{stockResult.ticketItemId}</dd>
                    <dt className="text-muted-foreground">{t("admin.saga.fields.redisStock")}</dt>
                    <dd className="font-mono font-semibold">
                      {stockResult.redisStock === -1
                        ? t("admin.saga.notWarmed")
                        : stockResult.redisStock}
                    </dd>
                    <dt className="text-muted-foreground">{t("admin.saga.fields.warmed")}</dt>
                    <dd>
                      <Badge variant={stockResult.warmed ? "success" : "neutral"}>
                        {stockResult.warmed ? t("common.yes") : t("common.no")}
                      </Badge>
                    </dd>
                  </dl>
                </div>
              )}
            </CardContent>
          </Form>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">{t("admin.saga.partitionsTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 p-5">
            <ErrorBanner message={ensureError} />
            <SuccessBanner message={ensureMessage} />
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <p className="text-sm text-muted-foreground">
                {t("admin.saga.partitionsDescription")}
              </p>
              <Button onClick={ensurePartitions} loading={ensureLoading} variant="primary">
                {ensureLoading ? t("admin.saga.running") : t("admin.saga.ensure")}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
