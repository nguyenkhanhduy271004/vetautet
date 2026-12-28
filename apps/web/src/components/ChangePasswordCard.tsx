"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Field, Form } from "@/components/ui/Form";
import { Input } from "@/components/ui/Input";
import { useI18n } from "@/i18n/i18n-provider";
import { getErrorMessage } from "@/lib/api-client";
import { passwordProblem } from "@/lib/password";

const EMPTY = { current: "", next: "", repeated: "" };

export function ChangePasswordCard() {
  const { t } = useI18n();
  const { changePassword } = useAuth();
  const [values, setValues] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    setSuccess(null);
    const problem = passwordProblem(values.next, values.repeated);
    setError(problem ? t(problem) : null);
    if (problem) return;
    setSaving(true);
    try {
      await changePassword(values.current, values.next);
      setValues(EMPTY);
      setSuccess(t("profile.password.saved"));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const field = (id: keyof typeof EMPTY, label: string, autoComplete: string, placeholder?: string) => (
    <Field id={`password-${id}`} label={label} required>
      <Input
        id={`password-${id}`}
        type="password"
        value={values[id]}
        onChange={(e) => setValues((v) => ({ ...v, [id]: e.target.value }))}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required
      />
    </Field>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("profile.password.title")}</CardTitle>
      </CardHeader>
      <Form onSubmit={handleSubmit}>
        <CardContent className="flex flex-col gap-4">
          <ErrorBanner message={error} />
          <SuccessBanner message={success} />
          {field("current", t("profile.password.current"), "current-password")}
          {field("next", t("auth.newPassword"), "new-password", t("auth.newPasswordHint"))}
          {field("repeated", t("auth.repeatPassword"), "new-password")}
          <Button type="submit" variant="primary" loading={saving} className="w-fit">
            <KeyRound className="h-4 w-4" />
            {saving ? t("common.saving") : t("profile.password.submit")}
          </Button>
        </CardContent>
      </Form>
    </Card>
  );
}
