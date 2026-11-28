"use client";

import { useState } from "react";
import { Boxes, GitBranch, Layers, Search } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiGet, apiPost, getErrorMessage } from "@/lib/api-client";
import type { SagaLookupResponse, SagaStockResponse, SimpleMessageResponse } from "@/types/api";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { AdminHeader } from "@/components/AdminHeader";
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

  if (authLoading) return <Spinner label="Đang tải quyền quản trị..." />;
  if (role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ErrorBanner message="Forbidden: this area is only available to administrators." />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader
        title="Công cụ Saga & Tồn kho Redis"
        description="Tra cứu saga xử lý đơn hàng, kiểm tra tồn kho Redis và đảm bảo phân vùng Kafka."
        icon={GitBranch}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="bg-surface-muted/70">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Search className="h-4 w-4 text-primary" />
              Tra cứu Saga theo mã đơn hàng
            </CardTitle>
          </CardHeader>
          <form onSubmit={lookupSaga}>
            <CardContent className="flex flex-col gap-3 p-5">
              <ErrorBanner message={sagaError} />
              <div className="flex gap-2">
                <Input
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="Nhập mã đơn hàng (Order number)"
                  required
                  className="flex-1 font-mono"
                />
                <Button type="submit" loading={sagaLoading}>
                  {sagaLoading ? "Đang tra cứu..." : "Tra cứu"}
                </Button>
              </div>
              {sagaResult && (
                <div className="rounded-xl border border-border bg-surface-muted p-4 text-sm">
                  {sagaResult.found ? (
                    <dl className="grid grid-cols-2 gap-y-2">
                      <dt className="text-muted-foreground">Saga ID</dt>
                      <dd className="font-mono text-xs font-semibold">{sagaResult.sagaId}</dd>
                      <dt className="text-muted-foreground">Order number</dt>
                      <dd className="font-mono text-xs font-semibold">{sagaResult.orderNumber}</dd>
                      <dt className="text-muted-foreground">Step</dt>
                      <dd className="font-mono text-xs">{sagaResult.step}</dd>
                      <dt className="text-muted-foreground">Status</dt>
                      <dd>
                        <Badge variant={statusBadgeVariant(sagaResult.status)}>
                          {sagaResult.status}
                        </Badge>
                      </dd>
                      <dt className="text-muted-foreground">Version</dt>
                      <dd className="font-mono text-xs">{sagaResult.version}</dd>
                      <dt className="text-muted-foreground">Last error</dt>
                      <dd className="text-xs">{sagaResult.lastError || "-"}</dd>
                      <dt className="text-muted-foreground">Updated at</dt>
                      <dd className="text-xs">{formatDate(sagaResult.updatedAt)}</dd>
                    </dl>
                  ) : (
                    <p className="text-muted-foreground">Không tìm thấy saga cho đơn hàng này.</p>
                  )}
                </div>
              )}
            </CardContent>
          </form>
        </Card>

        <Card>
          <CardHeader className="bg-surface-muted/70">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Boxes className="h-4 w-4 text-primary" />
              Kiểm tra tồn kho Redis theo Ticket Item ID
            </CardTitle>
          </CardHeader>
          <form onSubmit={lookupStock}>
            <CardContent className="flex flex-col gap-3 p-5">
              <ErrorBanner message={stockError} />
              <div className="flex gap-2">
                <Input
                  value={ticketItemId}
                  onChange={(e) => setTicketItemId(e.target.value)}
                  placeholder="Nhập Ticket item ID"
                  required
                  className="flex-1 font-mono"
                />
                <Button type="submit" loading={stockLoading}>
                  {stockLoading ? "Đang kiểm tra..." : "Kiểm tra"}
                </Button>
              </div>
              {stockResult && (
                <div className="rounded-xl border border-border bg-surface-muted p-4 text-sm">
                  <dl className="grid grid-cols-2 gap-y-2">
                    <dt className="text-muted-foreground">Ticket item ID</dt>
                    <dd className="font-mono font-semibold">{stockResult.ticketItemId}</dd>
                    <dt className="text-muted-foreground">Redis stock</dt>
                    <dd className="font-mono font-semibold">
                      {stockResult.redisStock === -1
                        ? "Chưa warm vào Redis (-1)"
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

        <Card className="lg:col-span-2">
          <CardHeader className="bg-surface-muted/70">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Layers className="h-4 w-4 text-primary" />
              Đảm bảo Kafka partitions
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 p-5">
            <ErrorBanner message={ensureError} />
            <SuccessBanner message={ensureMessage} />
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <p className="text-sm text-muted-foreground">
                Kiểm tra và khởi tạo đầy đủ Kafka topic partitions phục vụ luồng đặt vé Saga.
              </p>
              <Button onClick={ensurePartitions} loading={ensureLoading} variant="primary">
                {ensureLoading ? "Đang thực thi..." : "Ensure partitions"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
