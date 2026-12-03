"use client";

import { useState } from "react";
import Field from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const DEMO = ["rahul@demo", "sneha@demo", "meera@demo", "arjun@demo"];

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (!email.includes("@")) found.email = "Enter your email, for example rahul@demo";
    if (!password) found.password = "Enter your password";
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = await response.json();
      if (!response.ok) {
        const detail = typeof body.detail === "string" ? body.detail : "Could not log in";
        setErrors({ form: detail });
        setBusy(false);
        return;
      }
      const next = new URLSearchParams(window.location.search).get("next");
      // Only follow "next" inside the user's own area; never to another site.
      const ownArea = next && (next === body.home || next.startsWith(`${body.home}/`));
      window.location.assign(ownArea ? next : body.home);
    } catch {
      setErrors({ form: "Cannot reach the server. Check your connection." });
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center p-4">
      <h1 className="text-3xl">Log in</h1>
      <p className="mt-1 text-sm text-muted-foreground">EVConnect · Pune pilot</p>
      <form onSubmit={submit} noValidate className="mt-6 grid gap-4">
        <Field id="email" label="Email" error={errors.email}>
          <Input
            id="email"
            inputMode="email"
            autoComplete="username"
            className="h-11"
            value={email}
            aria-invalid={!!errors.email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field id="password" label="Password" error={errors.password}>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            className="h-11"
            value={password}
            aria-invalid={!!errors.password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {errors.form && (
          <p role="alert" className="text-sm text-danger">
            {errors.form}
          </p>
        )}
        <Button type="submit" disabled={busy} className="h-11">
          {busy ? "Logging in…" : "Log in"}
        </Button>
      </form>
      <div className="mt-6 rounded-xl bg-mint p-4 text-sm text-mint-ink">
        <p className="font-semibold">Demo accounts (sample data, password demo1234)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {DEMO.map((account) => (
            <button
              key={account}
              type="button"
              className="rounded-md border border-mint-ink px-2 py-1"
              onClick={() => setEmail(account)}
            >
              {account}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
