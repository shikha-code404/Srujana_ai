import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { backendUrl, homeFor, isSameOrigin, readToken, TOKEN_COOKIE } from "@/lib/session";

export async function POST(request: Request) {
  if (process.env.EXHIBITION_MODE === "true")
    return NextResponse.json({ detail: "Use temporary sandbox registration." }, { status: 403 });
  if (!isSameOrigin(request)) return NextResponse.json({ detail: "Forbidden" }, { status: 403 });

  let upstream: Response;
  try {
    upstream = await fetch(`${backendUrl()}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: await request.text(),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ detail: "The backend is not reachable" }, { status: 502 });
  }
  const body = await upstream.json().catch(() => ({}));
  if (!upstream.ok) return NextResponse.json(body, { status: upstream.status });

  const session = readToken(body.access_token);
  if (!session) return NextResponse.json({ detail: "Invalid token" }, { status: 502 });

  (await cookies()).set(TOKEN_COOKIE, body.access_token, {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:",
    path: "/",
    maxAge: body.expires_in,
  });
  // The token itself is never returned to the browser.
  return NextResponse.json({ home: homeFor(session.role) });
}
