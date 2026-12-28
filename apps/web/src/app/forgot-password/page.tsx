"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthCard } from "@/components/AuthCard";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Button } from "@/components/ui/Button";
import { Field, Form } from "@/components/ui/Form";
import { Input } from "@/components/ui/Input";
import { useI18n } from "@/i18n/i18n-provider";
import { apiPost, getErrorMessage } from "@/lib/api-client";

export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await apiPost("/auth/forgot-password", { username: username.trim() }, { skipAuth: true });
      setSent(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard title={t("auth.forgot.title")} subtitle={t("auth.forgot.subtitle")}>
      {sent ? (
        <SuccessBanner message={t("auth.forgot.sent")} />
      ) : (
        <Form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <ErrorBanner message={error} />
          <Field id="username" label={t("auth.username")} required>
            <Input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t("auth.login.usernamePlaceholder")}
              autoComplete="username"
              required
              autoFocus
            />
          </Field>
          <Button type="submit" variant="primary" size="lg" loading={submitting} className="mt-2 w-full">
            {t("auth.forgot.submit")}
          </Button>
        </Form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          {t("auth.forgot.backToLogin")}
        </Link>
      </p>
    </AuthCard>
  );
}
