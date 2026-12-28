"use client";

import { useEffect, useState } from "react";
import { AuthCard } from "@/components/AuthCard";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Button } from "@/components/ui/Button";
import { Field, Form } from "@/components/ui/Form";
import { Input } from "@/components/ui/Input";
import { useI18n } from "@/i18n/i18n-provider";
import { apiPost, clearTokens, getErrorMessage } from "@/lib/api-client";
import { passwordProblem } from "@/lib/password";

export default function ResetPasswordPage() {
  const { t } = useI18n();
  // undefined until the address has been read, which only the browser can do.
  const [token, setToken] = useState<string | undefined>();
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the hash never reaches the server render
    setToken(window.location.hash.slice(1));
  }, []);

  const handleSubmit = async () => {
    const problem = passwordProblem(password, repeated);
    setError(problem ? t(problem) : null);
    if (problem) return;
    setSubmitting(true);
    try {
      await apiPost("/auth/reset-password", { token, newPassword: password }, { skipAuth: true });
      clearTokens(); // the reset ended every session of the account
      setDone(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard title={t("auth.reset.title")} subtitle={t("auth.reset.subtitle")}>
      {done ? (
        <SuccessBanner message={t("auth.reset.done")} />
      ) : token === "" ? (
        <ErrorBanner message={t("auth.reset.noToken")} />
      ) : (
        <Form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <ErrorBanner message={error} />
          <Field id="newPassword" label={t("auth.newPassword")} required>
            <Input
              id="newPassword"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("auth.newPasswordHint")}
              autoComplete="new-password"
              required
            />
          </Field>
          <Field id="repeatPassword" label={t("auth.repeatPassword")} required>
            <Input
              id="repeatPassword"
              type="password"
              value={repeated}
              onChange={(e) => setRepeated(e.target.value)}
              autoComplete="new-password"
              required
            />
          </Field>
          <Button type="submit" variant="primary" size="lg" loading={submitting} className="mt-2 w-full">
            {t("auth.reset.submit")}
          </Button>
        </Form>
      )}
      <p className="mt-6 text-center text-sm">
        {/* A full page load, so nothing of an ended session stays in memory. */}
        <a href={done ? "/login" : "/forgot-password"} className="font-medium text-foreground underline-offset-4 hover:underline">
          {done ? t("common.login") : t("auth.reset.askAgain")}
        </a>
      </p>
    </AuthCard>
  );
}
