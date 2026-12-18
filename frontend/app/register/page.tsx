"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import Field from "@/components/Field";
import SetupFrame from "@/components/owner/SetupFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loginIdentity, register } from "@/lib/auth";
import { go } from "@/lib/navigate";

export default function RegisterPage() {
  return (
    <Suspense>
      <RegistrationForm />
    </Suspense>
  );
}

function RegistrationForm() {
  const temporary = useSearchParams().get("sandbox") === "1";
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const identity = loginIdentity(String(form.get("identifier")));
    const name = String(form.get("name")).trim();
    const password = String(form.get("password"));
    if (
      identity.username !== undefined &&
      !/^[a-z0-9][a-z0-9._-]{2,31}$/i.test(identity.username)
    ) {
      setError(
        "Use 3–32 characters for a username. Start with a letter or number. You can also use dots, underscores and hyphens.",
      );
      return;
    }
    if (identity.email && !/^[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+$/.test(identity.email)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!name) {
      setError("Enter your name.");
      return;
    }
    if ([...password].length < 10 || new TextEncoder().encode(password).length > 72) {
      setError("Use at least 10 characters and at most 72 bytes for your password.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { home } = await register(
        { ...identity, name, password },
        "Check your account details and try again.",
      );
      go(home);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <SetupFrame
      step={1}
      title="Create your driver account"
      description={
        temporary
          ? "Temporary sandbox account. Use a fictional name and a throwaway password. Your password is discarded."
          : "Add your EV next so we can match you with compatible chargers. Accounts created on 19 December 2026 (IST) can explore EVConnect but cannot make live bookings."
      }
    >
      <form method="post" onSubmit={submit} className="grid gap-5">
        <Field id="identifier" label="Username or email">
          <Input
            id="identifier"
            name="identifier"
            required
            minLength={3}
            maxLength={254}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Choose a username or use your email"
          />
        </Field>
        <Field id="name" label="Name">
          <Input
            id="name"
            name="name"
            required
            maxLength={120}
            autoComplete="name"
            placeholder="Your full name"
          />
        </Field>
        <Field id="password" label="Password">
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={visible ? "text" : "password"}
              className="pr-11"
              required
              minLength={10}
              maxLength={72}
              autoComplete="new-password"
              aria-describedby="password-hint"
            />
            <button
              className="absolute top-0 right-0 grid size-12 place-items-center text-muted-ink"
              type="button"
              onClick={() => setVisible(!visible)}
              aria-label={visible ? "Hide password" : "Show password"}
            >
              {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          <p id="password-hint" className="text-xs text-muted-ink">
            Use at least 10 characters.
          </p>
        </Field>
        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" loading={busy}>
          Create account <ArrowRight aria-hidden />
        </Button>
      </form>
    </SetupFrame>
  );
}
