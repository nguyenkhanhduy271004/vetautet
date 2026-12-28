"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Camera, Save, ShieldCheck, TicketCheck, TrainFront, UploadCloud } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiPatch, apiPostForm, getErrorMessage, resolveApiUrl } from "@/lib/api-client";
import type { User } from "@/types/api";
import { ChangePasswordCard } from "@/components/ChangePasswordCard";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { useFormat } from "@/i18n/use-format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Field, Form } from "@/components/ui/Form";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";

const ROLE_LABELS: Record<string, MessageKey> = {
  ADMIN: "profile.roles.ADMIN",
  STAFF: "profile.roles.STAFF",
  USER: "profile.roles.USER",
};

export default function ProfilePage() {
  const { user, isLoading, setUser } = useAuth();
  const { t } = useI18n();
  const { formatDate } = useFormat();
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
      setEmailSuccess(t("profile.email.saved"));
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

  if (isLoading) return <Spinner label={t("profile.loading")} />;
  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <ErrorBanner message={t("profile.loginRequired")} />
      </div>
    );
  }

  const avatarUrl = resolveApiUrl(user.avatarPath);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-foreground">{t("profile.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("profile.subtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Avatar & quick shortcuts */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>{t("profile.avatar.title")}</CardTitle>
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
                    ? "border-foreground/50 bg-surface-muted"
                    : "border-border-strong hover:border-primary hover:bg-surface-hover"
                }`}
              >
                <span className="relative shrink-0">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={t("profile.avatar.alt")}
                      className="h-20 w-20 rounded-full object-cover ring-2 ring-border"
                    />
                  ) : (
                    <span className="flex h-20 w-20 items-center justify-center rounded-full bg-surface-hover text-xl font-medium text-foreground">
                      {user.username.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-border bg-surface text-muted-foreground">
                    <Camera className="h-3.5 w-3.5" />
                  </span>
                </span>
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <UploadCloud className="h-4 w-4 text-muted-foreground" />
                    {uploading ? t("profile.avatar.uploading") : t("profile.avatar.dropHint")}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {t("profile.avatar.formats")}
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
              <p className="text-xs font-semibold text-muted-foreground">
                {t("profile.shortcuts.title")}
              </p>
              <Link
                href="/orders"
                className="flex items-center justify-between rounded-lg border border-border bg-surface-muted px-3.5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              >
                <span className="flex items-center gap-2">
                  <TicketCheck className="h-4 w-4 text-muted-foreground" />
                  {t("profile.shortcuts.orders")}
                </span>
              </Link>
              <Link
                href="/"
                className="flex items-center justify-between rounded-lg border border-border bg-surface-muted px-3.5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              >
                <span className="flex items-center gap-2">
                  <TrainFront className="h-4 w-4 text-muted-foreground" />
                  {t("profile.shortcuts.newTrip")}
                </span>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Right column: Account details & email update */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle>{t("profile.info.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-y-3.5 text-sm text-foreground">
                <dt className="text-muted-foreground">{t("profile.info.username")}</dt>
                <dd className="font-semibold">{user.username}</dd>
                <dt className="text-muted-foreground">{t("profile.info.role")}</dt>
                <dd>
                  <Badge variant={user.role === "ADMIN" ? "primary" : "neutral"}>
                    {user.role === "ADMIN" && <ShieldCheck className="h-3 w-3" />}
                    {ROLE_LABELS[user.role] ? t(ROLE_LABELS[user.role]) : user.role}
                  </Badge>
                </dd>
                <dt className="text-muted-foreground">{t("profile.info.status")}</dt>
                <dd>
                  <Badge variant={user.isActive ? "success" : "danger"}>
                    {user.isActive ? t("profile.info.active") : t("profile.info.locked")}
                  </Badge>
                </dd>
                <dt className="text-muted-foreground">{t("profile.info.joined")}</dt>
                <dd>{formatDate(user.createdAt)}</dd>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("profile.email.title")}</CardTitle>
            </CardHeader>
            <Form onSubmit={handleEmailSave}>
              <CardContent className="flex flex-col gap-4">
                <ErrorBanner message={emailError} />
                <SuccessBanner message={emailSuccess} />
                <Field id="email" label={t("profile.email.label")}>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </Field>
                <Button type="submit" variant="primary" loading={savingEmail} className="w-fit">
                  <Save className="h-4 w-4" />
                  {savingEmail ? t("common.saving") : t("profile.email.submit")}
                </Button>
              </CardContent>
            </Form>
          </Card>

          <ChangePasswordCard />
        </div>
      </div>
    </div>
  );
}
