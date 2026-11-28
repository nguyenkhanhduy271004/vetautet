"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LogIn, Ticket } from "lucide-react";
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
    <div className="flex min-h-[calc(100vh-2rem)] items-center justify-center py-10">
      <div className="grid w-full max-w-3xl grid-cols-1 overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-card-hover)] md:grid-cols-5">
        <div className="relative hidden flex-col justify-between bg-primary p-8 text-primary-foreground md:col-span-2 md:flex">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
              <Ticket className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold">vetautet</span>
          </div>
          <div>
            <p className="text-xl font-semibold leading-snug">
              Flash-sale train tickets, booked in seconds.
            </p>
            <p className="mt-2 text-sm text-white/70">
              Sign in to grab seats before they&apos;re gone.
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 md:col-span-3">
          <h1 className="mb-1 text-xl font-semibold text-foreground">Welcome back</h1>
          <p className="mb-6 text-sm text-muted-foreground">
            Log in to continue to your account.
          </p>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <ErrorBanner message={error} />
            <div>
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" loading={submitting} className="mt-2 w-full">
              <LogIn className="h-4 w-4" />
              {submitting ? "Logging in..." : "Log in"}
            </Button>
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            No account?{" "}
            <Link href="/register" className="font-medium text-primary hover:underline">
              Register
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
