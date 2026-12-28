"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { getErrorMessage } from "@/lib/api-client";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Field, Form } from "@/components/ui/Form";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useI18n } from "@/i18n/i18n-provider";

/** Only same-site paths: "//evil.com" or "https://..." would be an open redirect. */
function safeReturnTo(value: string | null): string | null {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : null;
}

function destinationFor(role: string | null, returnTo: string | null): string {
  const wantsAdmin = !!returnTo && (returnTo === "/admin" || returnTo.startsWith("/admin/"));
  if (role === "ADMIN") return wantsAdmin ? returnTo : "/admin";
  return returnTo && !wantsAdmin ? returnTo : "/";
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, isAuthenticated, isLoading, role: currentRole } = useAuth();
  const { t } = useI18n();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const returnTo = safeReturnTo(searchParams.get("returnTo"));

  // Already signed in (e.g. the proxy bounced a session that predates its cookie): skip the form.
  useEffect(() => {
    if (!isLoading && isAuthenticated && !submitting) {
      router.replace(destinationFor(currentRole, returnTo));
    }
  }, [isLoading, isAuthenticated, submitting, currentRole, returnTo, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const role = await login(username, password);
      router.push(destinationFor(role, returnTo));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          {t("auth.backHome")}
        </Link>
        <LanguageSwitcher />
      </div>

      <div className="w-full max-w-md rounded-2xl border border-border bg-surface shadow-[var(--shadow-card)]">
        <div className="p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold text-foreground">{t("auth.login.title")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("auth.login.subtitle")}
            </p>
          </div>

          <Form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <ErrorBanner message={error} />
            <Field id="username" label={t("auth.username")} required>
              <Input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t("auth.login.usernamePlaceholder")}
                required
                autoFocus
              />
            </Field>
            <Field id="password" label={t("auth.password")} required>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("auth.passwordPlaceholder")}
                required
              />
            </Field>
            <Link href="/forgot-password" className="self-end text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {t("auth.login.forgot")}
            </Link>
            <Button type="submit" variant="primary" size="lg" loading={submitting} className="mt-2 w-full">
              {submitting ? t("auth.login.submitting") : t("common.login")}
            </Button>
          </Form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {t("auth.login.noAccount")}{" "}
            <Link href="/register" className="font-medium text-foreground underline-offset-4 hover:underline">
              {t("auth.login.registerNow")}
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
