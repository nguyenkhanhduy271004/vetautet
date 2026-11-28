"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BadgeCheck, TrainFront, UserPlus } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { getErrorMessage } from "@/lib/api-client";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register(username, password, email || undefined);
      router.push("/tickets");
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
              Tạo tài khoản để săn vé tàu Tết &amp; vé Flash Sale.
            </p>
            <p className="mt-2.5 text-xs leading-relaxed text-white/75">
              Lưu lịch sử đặt vé, theo dõi trạng thái thanh toán và nhận thông báo nhanh chóng.
            </p>
            <ul className="mt-5 flex flex-col gap-2 text-xs text-white/90">
              <li className="flex items-center gap-2">
                <BadgeCheck className="h-4 w-4 shrink-0 text-accent" />
                Đăng ký nhanh chưa tới 1 phút
              </li>
              <li className="flex items-center gap-2">
                <BadgeCheck className="h-4 w-4 shrink-0 text-accent" />
                Quản lý đơn hàng tập trung
              </li>
            </ul>
          </div>
        </div>

        <div className="p-6 sm:p-9 md:col-span-3">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-foreground">Đăng ký tài khoản</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Tạo tài khoản thành viên vetautet.vn miễn phí.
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
                placeholder="Chọn tên đăng nhập"
                required
                autoFocus
              />
            </div>
            <div>
              <Label htmlFor="email">
                Email <span className="font-normal text-muted-foreground">(tùy chọn)</span>
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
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
              <UserPlus className="h-4 w-4" />
              {submitting ? "Đang tạo tài khoản..." : "Đăng ký tài khoản"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Đã có tài khoản?{" "}
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Đăng nhập
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
