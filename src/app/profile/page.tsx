"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Save,
  ShieldCheck,
  TicketCheck,
  TrainFront,
  UploadCloud,
  UserCircle2,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiPatch, apiPostForm, getErrorMessage, resolveApiUrl } from "@/lib/api-client";
import type { User } from "@/types/api";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";

export default function ProfilePage() {
  const { user, isLoading, setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync local form field from loaded user
    if (user) setEmail(user.email ?? "");
  }, [user]);

  const handleEmailSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setEmailSuccess(null);
    setSavingEmail(true);
    try {
      const updated = await apiPatch<User>("/users/me", { email: email || undefined });
      setUser(updated);
      setEmailSuccess("Đã cập nhật thông tin tài khoản.");
    } catch (err) {
      setEmailError(getErrorMessage(err));
    } finally {
      setSavingEmail(false);
    }
  };

  const uploadAvatar = async (file: File) => {
    setAvatarError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("avatar", file);
      const updated = await apiPostForm<User>("/users/me/avatar", form);
      setUser(updated);
    } catch (err) {
      setAvatarError(getErrorMessage(err));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadAvatar(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await uploadAvatar(file);
  };

  if (isLoading) return <Spinner label="Đang tải thông tin tài khoản..." />;
  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <ErrorBanner message="Bạn cần đăng nhập để xem thông tin tài khoản." />
      </div>
    );
  }

  const avatarUrl = resolveApiUrl(user.avatarPath);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">Tài khoản của tôi</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Quản lý ảnh đại diện, email liên hệ và trạng thái tài khoản đặt vé.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Avatar & quick shortcuts */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <Card>
            <CardHeader className="bg-surface-muted/70">
              <CardTitle>Ảnh đại diện</CardTitle>
            </CardHeader>
            <CardContent className="p-5">
              <ErrorBanner message={avatarError} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                disabled={uploading}
                className={`mt-2 flex w-full cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed px-4 py-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  dragOver
                    ? "border-primary bg-primary-light"
                    : "border-border-strong hover:border-primary hover:bg-surface-hover"
                }`}
              >
                <span className="relative shrink-0">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt="Avatar"
                      className="h-20 w-20 rounded-full object-cover ring-2 ring-border"
                    />
                  ) : (
                    <span className="flex h-20 w-20 items-center justify-center rounded-full bg-navy text-xl font-bold text-white ring-2 ring-border">
                      {user.username.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-accent text-white shadow-sm">
                    <Camera className="h-3.5 w-3.5" />
                  </span>
                </span>
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <UploadCloud className="h-4 w-4 text-primary" />
                    {uploading ? "Đang tải lên..." : "Nhấn hoặc kéo ảnh vào đây"}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Hỗ trợ định dạng PNG hoặc JPG.
                  </span>
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                disabled={uploading}
                className="hidden"
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-2.5 p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Lối tắt nhanh
              </p>
              <Link
                href="/orders"
                className="flex items-center justify-between rounded-lg border border-border bg-surface-muted px-3.5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              >
                <span className="flex items-center gap-2">
                  <TicketCheck className="h-4 w-4 text-primary" />
                  Đơn đặt vé của tôi
                </span>
              </Link>
              <Link
                href="/"
                className="flex items-center justify-between rounded-lg border border-border bg-surface-muted px-3.5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              >
                <span className="flex items-center gap-2">
                  <TrainFront className="h-4 w-4 text-accent" />
                  Tìm chuyến tàu mới
                </span>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Right column: Account details & email update */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCircle2 className="h-4 w-4 text-primary" />
                Thông tin tài khoản
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-y-3.5 text-sm text-foreground">
                <dt className="text-muted-foreground">Tên đăng nhập</dt>
                <dd className="font-semibold">{user.username}</dd>
                <dt className="text-muted-foreground">Vai trò</dt>
                <dd>
                  <Badge variant={user.role === "ADMIN" ? "primary" : "neutral"}>
                    {user.role === "ADMIN" && <ShieldCheck className="h-3 w-3" />}
                    {user.role}
                  </Badge>
                </dd>
                <dt className="text-muted-foreground">Trạng thái</dt>
                <dd>
                  <Badge variant={user.isActive ? "success" : "danger"}>
                    {user.isActive ? "Đang hoạt động" : "Tạm khóa"}
                  </Badge>
                </dd>
                <dt className="text-muted-foreground">Ngày tham gia</dt>
                <dd>{formatDate(user.createdAt)}</dd>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Cập nhật email nhận thông báo vé</CardTitle>
            </CardHeader>
            <form onSubmit={handleEmailSave}>
              <CardContent className="flex flex-col gap-4">
                <ErrorBanner message={emailError} />
                <SuccessBanner message={emailSuccess} />
                <div>
                  <Label htmlFor="email">Địa chỉ email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                <Button type="submit" variant="primary" loading={savingEmail} className="w-fit">
                  <Save className="h-4 w-4" />
                  {savingEmail ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </CardContent>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
