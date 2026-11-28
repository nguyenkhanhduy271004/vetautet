"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, BadgeCheck, LogIn, TrainFront } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { getErrorMessage } from "@/lib/api-client";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
      const returnTo = searchParams.get("returnTo");
      router.push(returnTo || "/tickets");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="mb-4 w-full max-w-4xl">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Về trang chủ tìm vé
        </Link>
      </div>

      <div className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-search)] md:grid-cols-5">
        <div className="relative hidden flex-col justify-between bg-gradient-to-br from-navy-dark via-navy to-[#00559b] p-8 text-white md:col-span-2 md:flex">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-white">
              <TrainFront className="h-5 w-5" />
            </span>
            <div>
              <span className="text-lg font-bold tracking-tight">
                vetautet<span className="text-accent">.vn</span>
              </span>
              <span className="block text-[10px] text-white/70">VÉ TÀU TRỰC TUYẾN</span>
            </div>
          </div>

          <div>
            <p className="text-xl font-bold leading-snug">
              Đặt vé tàu Tết &amp; vé Flash Sale chỉ trong vài bước.
            </p>
            <p className="mt-2.5 text-xs leading-relaxed text-white/75">
              Đăng nhập để giữ chỗ tức thì, thanh toán trực tuyến và theo dõi đơn hàng theo thời
              gian thực.
            </p>
            <ul className="mt-5 flex flex-col gap-2 text-xs text-white/90">
              <li className="flex items-center gap-2">
                <BadgeCheck className="h-4 w-4 shrink-0 text-accent" />
                Giá vé niêm yết rõ ràng
              </li>
              <li className="flex items-center gap-2">
                <BadgeCheck className="h-4 w-4 shrink-0 text-accent" />
                Hỗ trợ VNPay, MoMo, Thẻ &amp; Tiền mặt
              </li>
            </ul>
          </div>
        </div>

        <div className="p-6 sm:p-9 md:col-span-3">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-foreground">Đăng nhập tài khoản</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Chào mừng bạn quay lại vetautet.vn
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <ErrorBanner message={error} />
            <div>
              <Label htmlFor="username">Tên đăng nhập</Label>
              <Input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nhập tên đăng nhập"
                required
                autoFocus
              />
            </div>
            <div>
              <Label htmlFor="password">Mật khẩu</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                required
              />
            </div>
            <Button type="submit" variant="accent" size="lg" loading={submitting} className="mt-2 w-full">
              <LogIn className="h-4 w-4" />
              {submitting ? "Đang đăng nhập..." : "Đăng nhập"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Chưa có tài khoản?{" "}
            <Link href="/register" className="font-semibold text-primary hover:underline">
              Đăng ký ngay
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
