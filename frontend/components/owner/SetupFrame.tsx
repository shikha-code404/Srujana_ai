"use client";

import Link from "next/link";
import AccessLayout from "@/components/AccessLayout";
import { Check } from "lucide-react";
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
    <AccessLayout
      step={step}
      action={
        step === 1 ? (
          <Link
            className="inline-flex min-h-10 items-center rounded-full border border-warm-border px-5 hover:bg-limestone"
            href={loginPath}
          >
            Log in
          </Link>
        ) : (
          <button
            type="button"
            className="inline-flex min-h-10 items-center rounded-full border border-warm-border px-5 hover:bg-limestone"
            onClick={async () => {
              await logout();
              go(loginPath);
            }}
          >
            Log out
          </button>
        )
      }
    >
      <ol aria-label="Driver setup" className="mb-8 flex items-center">
        {steps.map((label, index) => (
          <li
            key={label}
            aria-current={index + 1 === step ? "step" : undefined}
            className={`flex items-center gap-1.5 text-xs font-semibold sm:text-sm ${index ? "flex-1 before:mx-1 before:h-px before:flex-1 before:bg-border sm:before:mx-2" : ""} ${index + 1 === step ? "text-burnt" : index < step ? "text-avail" : "text-muted-ink"}`}
          >
            <span
              className={`grid size-6 place-items-center rounded-full text-xs sm:size-8 ${index + 1 === step ? "bg-burnt text-white" : index < step ? "bg-avail-soft" : "bg-sand"}`}
            >
              {index + 1 < step ? <Check aria-label="Complete" className="size-3.5" /> : index + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>
      <div aria-live="polite" className="mb-6">
        <h1 className="font-serif text-[2.65rem] leading-[1.05] font-normal tracking-tight text-pine sm:text-5xl">
          {title}
        </h1>
        <p className="mt-3 text-[15px] text-muted-ink">{description}</p>
      </div>
      {children}
    </AccessLayout>
  );
}
