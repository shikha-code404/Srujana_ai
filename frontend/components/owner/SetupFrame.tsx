"use client";

import Link from "next/link";
import { Check, Zap } from "lucide-react";
import { logout } from "@/lib/auth";
import { go } from "@/lib/navigate";
import { appPath } from "@/lib/target";

const steps = ["Account", "Vehicle", "Charging"];

export default function SetupFrame({
  step,
  title,
  description,
  children,
}: {
  step: 1 | 2 | 3;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const loginPath = appPath("/login?entrance=driver");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4 py-6 sm:py-10">
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-bold">
          <span className="grid size-8 place-items-center rounded-lg bg-pine text-paper">
            <Zap className="size-4" aria-hidden />
          </span>
          EVConnect
        </div>
        {step === 1 ? (
          <Link className="text-sm font-semibold text-burnt hover:underline" href={loginPath}>
            Log in
          </Link>
        ) : (
          <button
            type="button"
            className="text-sm font-semibold text-burnt hover:underline"
            onClick={async () => {
              await logout();
              go(loginPath);
            }}
          >
            Log out
          </button>
        )}
      </header>
      <div className="rounded-2xl border bg-paper p-5 shadow-sm sm:p-8">
        <ol aria-label="Driver setup" className="mb-6 flex items-center">
          {steps.map((label, index) => (
            <li
              key={label}
              aria-current={index + 1 === step ? "step" : undefined}
              className={`flex items-center gap-1.5 text-xs font-semibold sm:text-sm ${index ? "flex-1 before:mx-1 before:h-px before:flex-1 before:bg-border sm:before:mx-2" : ""} ${index + 1 === step ? "text-burnt" : index < step ? "text-avail" : "text-muted-ink"}`}
            >
              <span
                className={`grid size-5 place-items-center rounded-full text-xs sm:size-6 ${index + 1 === step ? "bg-burnt text-white" : index < step ? "bg-avail-soft" : "bg-sand"}`}
              >
                {index + 1 < step ? (
                  <Check aria-label="Complete" className="size-3.5" />
                ) : (
                  index + 1
                )}
              </span>
              {label}
            </li>
          ))}
        </ol>
        <div aria-live="polite" className="mb-6">
          <h1 className="font-editorial text-4xl leading-tight font-normal">{title}</h1>
          <p className="mt-1 text-sm text-muted-ink">{description}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
