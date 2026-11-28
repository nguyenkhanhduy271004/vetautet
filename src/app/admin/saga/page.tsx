"use client";

import { useState } from "react";
import { Boxes, GitBranch, Layers, Search } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import type { SagaLookupResponse, SagaStockResponse, SimpleMessageResponse } from "@/types/api";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge, statusBadgeVariant } from "@/components/ui/Badge";

export default function AdminSagaPage() {
  const { role, isLoading: authLoading } = useAuth();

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

  if (authLoading) return <Spinner label="Loading..." />;
  if (role !== "ADMIN") {
    return <ErrorBanner message="Forbidden: this area is only available to administrators." />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-light text-primary">
          <GitBranch className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Saga &amp; stock tools</h1>
          <p className="text-sm text-muted-foreground">
            Debug order sagas, Redis stock, and Kafka partitions.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Search className="h-4 w-4 text-primary" />
            Look up saga by order number
          </CardTitle>
        </CardHeader>
        <form onSubmit={lookupSaga}>
          <CardContent className="flex flex-col gap-3">
            <ErrorBanner message={sagaError} />
            <div className="flex gap-2">
              <Input
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="Order number"
                required
                className="flex-1"
              />
              <Button type="submit" loading={sagaLoading}>
                {sagaLoading ? "Looking up..." : "Look up"}
              </Button>
            </div>
            {sagaResult && (
              <div className="rounded-lg bg-surface-hover p-3 text-sm">
                {sagaResult.found ? (
                  <dl className="grid grid-cols-2 gap-y-1.5">
                    <dt className="text-muted-foreground">Saga ID</dt>
                    <dd>{sagaResult.sagaId}</dd>
                    <dt className="text-muted-foreground">Order number</dt>
                    <dd>{sagaResult.orderNumber}</dd>
                    <dt className="text-muted-foreground">Step</dt>
                    <dd>{sagaResult.step}</dd>
                    <dt className="text-muted-foreground">Status</dt>
                    <dd>
                      <Badge variant={statusBadgeVariant(sagaResult.status)}>
                        {sagaResult.status}
                      </Badge>
                    </dd>
                    <dt className="text-muted-foreground">Version</dt>
                    <dd>{sagaResult.version}</dd>
                    <dt className="text-muted-foreground">Last error</dt>
                    <dd>{sagaResult.lastError || "-"}</dd>
                    <dt className="text-muted-foreground">Updated at</dt>
                    <dd>{formatDate(sagaResult.updatedAt)}</dd>
                  </dl>
                ) : (
                  <p className="text-muted-foreground">No saga found for this order.</p>
                )}
              </div>
            )}
          </CardContent>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Boxes className="h-4 w-4 text-primary" />
            Look up Redis stock by ticket item ID
          </CardTitle>
        </CardHeader>
        <form onSubmit={lookupStock}>
          <CardContent className="flex flex-col gap-3">
            <ErrorBanner message={stockError} />
            <div className="flex gap-2">
              <Input
                value={ticketItemId}
                onChange={(e) => setTicketItemId(e.target.value)}
                placeholder="Ticket item ID"
                required
                className="flex-1"
              />
              <Button type="submit" loading={stockLoading}>
                {stockLoading ? "Looking up..." : "Look up"}
              </Button>
            </div>
            {stockResult && (
              <div className="rounded-lg bg-surface-hover p-3 text-sm">
                <dl className="grid grid-cols-2 gap-y-1.5">
                  <dt className="text-muted-foreground">Ticket item ID</dt>
                  <dd>{stockResult.ticketItemId}</dd>
                  <dt className="text-muted-foreground">Redis stock</dt>
                  <dd>
                    {stockResult.redisStock === -1
                      ? "Not warmed into Redis yet"
                      : stockResult.redisStock}
                  </dd>
                  <dt className="text-muted-foreground">Warmed</dt>
                  <dd>
                    <Badge variant={stockResult.warmed ? "success" : "neutral"}>
                      {stockResult.warmed ? "Yes" : "No"}
                    </Badge>
                  </dd>
                </dl>
              </div>
            )}
          </CardContent>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Layers className="h-4 w-4 text-primary" />
            Ensure Kafka partitions
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ErrorBanner message={ensureError} />
          <SuccessBanner message={ensureMessage} />
          <Button onClick={ensurePartitions} loading={ensureLoading} className="w-fit">
            {ensureLoading ? "Running..." : "Ensure partitions"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
