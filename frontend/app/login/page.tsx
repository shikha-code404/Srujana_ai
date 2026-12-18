"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import Field from "@/components/Field";
import { LoadingState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthError, login } from "@/lib/auth";
import { go } from "@/lib/navigate";
import AccessLayout from "@/components/AccessLayout";
import { appPath } from "@/lib/target";

import { Roles } from "@/components/SandboxRoles";
type EntranceKind = "driver" | "operator" | "shared";

function resolveEntrance(nextParam: string | null, entranceParam: string | null): EntranceKind {
  if (entranceParam === "driver" || nextParam?.startsWith("/owner")) return "driver";
  if (
    entranceParam === "operator" ||
    nextParam?.startsWith("/operator") ||
    nextParam?.startsWith("/planner")
  ) {
    return "operator";
  }
  return "shared";
}

const subtitles = {
  driver: "Find compatible chargers, manage bookings and open your QR pass.",
  operator: "Open your assigned station dashboard.",
  shared: "Sign in to your driver, operator or planner workspace.",
};

function LoginForm() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const entrance = resolveEntrance(nextParam, searchParams.get("entrance"));

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ identifier?: string; password?: string; form?: string }>(
    {},
  );
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (!identifier.trim()) found.identifier = "Enter your username or email";
    if (!password) found.password = "Enter your password";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const { home } = await login(identifier, password);
      // Only follow "next" when it stays inside the user's authorized workspace.
      const area = home.replace(/\/$/, "");
      const ownArea = nextParam && (nextParam === area || nextParam.startsWith(`${area}/`));
      if (ownArea) go(nextParam);
      else go(home);
    } catch (error) {
      setErrors({
        form:
          error instanceof AuthError
            ? error.message
            : "Cannot reach the server. Check your connection.",
      });
      setBusy(false);
    }
  }

  return (
    <AccessLayout
      action={
        <Link
          href="/"
          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-warm-border px-4 hover:bg-limestone"
        >
          <ArrowLeft size={16} aria-hidden /> Home
        </Link>
      }
    >
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.15em] text-burnt">
        <LockKeyhole size={16} aria-hidden /> Account sign-in
      </p>
      <h1 className="mt-4 font-serif text-5xl font-normal tracking-tight text-pine sm:text-6xl">
        Welcome <em className="text-burnt">back.</em>
      </h1>
      <p className="mt-3 text-muted-ink">{subtitles[entrance]}</p>
      <Roles />
      <form method="post" onSubmit={submit} noValidate className="mt-4 grid gap-4">
        <Field id="identifier" label="Username or email" error={errors.identifier}>
          <Input
            id="identifier"
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="username"
            placeholder="Username or email address"
            value={identifier}
            aria-invalid={!!errors.identifier}
            aria-describedby={errors.identifier ? "identifier-error" : undefined}
            onChange={(e) => setIdentifier(e.target.value)}
          />
        </Field>

        <Field id="password" label="Password" error={errors.password}>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              className="pr-11"
              value={password}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? "password-error" : undefined}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              aria-controls="password"
              aria-label={showPassword ? "Hide characters" : "Show characters"}
              aria-pressed={showPassword}
              title={showPassword ? "Hide characters" : "Show characters"}
              onClick={() => setShowPassword((v) => !v)}
              className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted-ink transition hover:bg-sand hover:text-charcoal focus-visible:ring-2 focus-visible:ring-burnt focus-visible:outline-none"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
            </button>
          </div>
        </Field>

        {errors.form && (
          <p
            role="alert"
            className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger"
          >
            {errors.form}
          </p>
        )}

        <Button type="submit" loading={busy} className="w-full">
          Log in <ArrowRight aria-hidden />
        </Button>
      </form>

      <p className="mt-4 border-t border-warm-border pt-3 text-center text-sm text-muted-ink">
        New driver?{" "}
        <Link href={appPath("/register")} className="font-semibold text-burnt hover:underline">
          Create a driver account
        </Link>
      </p>
    </AccessLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading sign in…" />}>
      <LoginForm />
    </Suspense>
  );
}
