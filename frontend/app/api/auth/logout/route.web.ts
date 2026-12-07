import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isSameOrigin, TOKEN_COOKIE } from "@/lib/session";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ detail: "Forbidden" }, { status: 403 });
  (await cookies()).delete(TOKEN_COOKIE);
  return NextResponse.json({ ok: true });
}
