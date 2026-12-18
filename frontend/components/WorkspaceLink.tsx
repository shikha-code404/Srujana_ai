"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
export default function WorkspaceLink({ href, ...props }: ComponentProps<typeof Link>) {
  const sandbox = usePathname().startsWith("/sandbox/");
  if (sandbox && href === "/") return <Link {...props} href="/sandbox" />;
  if (sandbox && typeof href === "string" && /^\/(owner|operator|planner)(\/|\?|$)/.test(href))
    return <Link {...props} href={"/sandbox" + href} />;
  return <Link {...props} href={href} />;
}
