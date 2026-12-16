"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ArrowLeft, Eye, EyeOff, Zap } from "lucide-react";
import Field from "@/components/Field";
import { LoadingState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthError, login } from "@/lib/auth";
import { go } from "@/lib/navigate";
import { appPath, isMobileBuild } from "@/lib/target";

const DEMO = [
  {
    email: "scooter@demo",
    title: "Ride an Ather 450X",
    detail: "Pune scooter · compatible LECCS bays",
    destination: "/owner?place=Deccan+Gymkhana&connector=LECCS&demo=scooter",
  },
  {
    email: "car@demo",
    title: "Drive a Tata Nexon.ev",
    detail: "Pune–Mumbai car · CCS2 fast charging",
    destination: "/owner?mode=corridor&connector=CCS2&demo=car",
  },
  {
    email: "meera@demo",
    title: "Run a station",
    detail: "Operator · live bays and walk-ins",
    destination: "/operator?demo=1",
  },
  {
    email: "arjun@demo",
    title: "Plan new stations",
    detail: "Planner · demand map and forecast",
    destination: null,
  },
];

const CORRIDOR_POINTS = [
  { city: "Pune", meta: "Urban hubs · 0 km" },
  { city: "Talegaon", meta: "Expressway ramp · 34 km" },
  { city: "Lonavala", meta: "Midway fast stop · 65 km" },
  { city: "Khalapur", meta: "Rest plaza · 90 km" },
  { city: "Panvel", meta: "Mumbai gateway · 120 km" },
];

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

function entranceCopy(kind: EntranceKind) {
  if (kind === "driver") {
    return {
      badge: "For drivers · Find & book chargers",
      headline: "Find your next charge.",
      subtitle: "Find compatible stations, reserve a charging window, and open your QR pass.",
    };
  }
  if (kind === "operator") {
    return {
      badge: "For operators & planners",
      headline: "Sign in to station control.",
      subtitle:
        "Sign in to open your station timeline and walk-in queue, or infrastructure planning if your account has planning access.",
    };
  }
  return {
    badge: "EVConnect · Pune–Mumbai Pilot",
    headline: "Sign in to EVConnect.",
    subtitle:
      "One sign-in opens the workspace for your role: driver search, operator station control, or infrastructure planning.",
  };
}

function LoginForm() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const entrance = resolveEntrance(nextParam, searchParams.get("entrance"));
  const copy = entranceCopy(entrance);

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
    await signIn(identifier, password);
  }

  async function signIn(address: string, secret: string, demoDestination?: string | null) {
    setErrors({});
    setBusy(true);
    try {
      const { home } = await login(address, secret);
      // Only follow "next" when it stays inside the user's authorized workspace.
      const area = home.replace(/\/$/, "");
      const ownArea = nextParam && (nextParam === area || nextParam.startsWith(`${area}/`));
      go(
        demoDestination && demoDestination.split("?")[0] === area
          ? appPath(demoDestination)
          : ownArea
            ? nextParam
            : home,
      );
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
    <div className="flex min-h-dvh flex-col bg-[#F4F0E7] text-[#252925]">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-4 sm:px-6 lg:px-8">
        <div className="mb-4 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[#252925] transition hover:bg-[#EAE3D3] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
          >
            <ArrowLeft className="size-4 text-[#A13E22]" aria-hidden />
            <span>EVConnect home</span>
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-stretch">
          {/* Sign-In Card (First at top on mobile) */}
          <div className="rounded-xl border border-[#D8D0C0] bg-[#FFFCF6] p-6 sm:p-8">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg bg-[#1E2C26] text-[#FAF7EE]">
                <Zap className="size-4" aria-hidden />
              </span>
              <span className="rounded-full border border-[#D8D0C0] bg-[#EAE3D3] px-2.5 py-0.5 text-xs font-semibold text-[#252925]">
                {copy.badge}
              </span>
            </div>

            <h1 className="font-editorial mt-4 text-4xl leading-tight font-normal tracking-tight text-[#252925]">
              {copy.headline}
            </h1>
            <p className="mt-1.5 text-[14px] text-[#5C6158]">{copy.subtitle}</p>

            <section
              aria-label="Try the demo"
              className="mt-5 rounded-xl border border-[#D8D0C0] bg-[#F4F0E7] p-4"
            >
              <h2 className="font-semibold">Try the demo</h2>
              <p className="mt-1 text-xs text-[#5C6158]">
                Choose a role to sign in with a ready-to-use account. Chargers, availability and
                payments are simulated.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(isMobileBuild ? DEMO.slice(0, 2) : DEMO).map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    disabled={busy}
                    onClick={() => void signIn(account.email, "demo1234", account.destination)}
                    className="min-h-12 rounded-lg border border-[#D8D0C0] bg-[#FFFCF6] px-3 py-2 text-left text-sm font-semibold hover:border-[#A13E22] focus-visible:ring-2 focus-visible:ring-[#A13E22] disabled:opacity-50"
                  >
                    {account.title}
                    <span className="block text-xs font-normal text-[#5C6158]">
                      {account.detail}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <form onSubmit={submit} noValidate className="mt-6 grid gap-4">
              <Field id="identifier" label="Username or email" error={errors.identifier}>
                <Input
                  id="identifier"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoComplete="username"
                  placeholder="rahul@demo"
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
                    className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#5C6158] transition hover:bg-[#EAE3D3] hover:text-[#252925] focus-visible:ring-2 focus-visible:ring-[#A13E22] focus-visible:outline-none"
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
                  className="rounded-lg border border-[#E5B2AE] bg-[#FCECEB] px-3 py-2 text-[13px] font-medium text-[#A62B21]"
                >
                  {errors.form}
                </p>
              )}

              <Button type="submit" loading={busy} className="w-full">
                Log in
              </Button>
            </form>
            <Link
              href={appPath("/register")}
              className="mt-4 block text-sm font-semibold underline"
            >
              New driver? Create an account
            </Link>
          </div>

          {/* Dark Pine Corridor Road-Atlas Panel */}
          <aside
            aria-label="Pune to Mumbai corridor illustration"
            className="flex flex-col justify-between gap-6 rounded-xl border border-[#32463D] bg-[#1E2C26] p-6 text-[#FAF7EE] sm:p-8"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#E6BE94]">
                Route atlas · MH 12 to Panvel
              </p>
              <h2 className="font-editorial mt-2 text-3xl font-normal text-[#FAF7EE]">
                One corridor, live bay state.
              </h2>
              <p className="mt-1.5 text-sm text-[#C2CDC7]">
                Every reservation attempt, walk-in arrival, and bay fault stays synchronized across
                driver search, operator control, and infrastructure planning.
              </p>
            </div>

            <ol className="grid gap-3.5">
              {CORRIDOR_POINTS.map((stop, idx) => (
                <li key={stop.city} className="relative flex items-center gap-3.5">
                  {idx < CORRIDOR_POINTS.length - 1 && (
                    <span
                      aria-hidden
                      className="absolute top-5 left-[7px] h-[calc(100%+0.4rem)] w-px bg-[#445C51]"
                    />
                  )}
                  <span
                    aria-hidden
                    className={`relative z-10 size-3.5 shrink-0 rounded-full border-2 ${
                      stop.city === "Lonavala"
                        ? "border-[#E6BE94] bg-[#A13E22]"
                        : "border-[#A5CEB9] bg-[#1E2C26]"
                    }`}
                  />
                  <div className="flex flex-1 items-baseline justify-between gap-2 border-b border-[#2B3E35] pb-2">
                    <span className="font-heading text-sm font-semibold text-[#FAF7EE]">
                      {stop.city}
                    </span>
                    <span className="text-xs text-[#C2CDC7] tabular-nums">{stop.meta}</span>
                  </div>
                </li>
              ))}
            </ol>

            <p className="text-xs text-[#9FB0A7]">
              Authorized accounts automatically open their permitted workspace while respecting
              verified return destinations.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading sign in…" />}>
      <LoginForm />
    </Suspense>
  );
}
