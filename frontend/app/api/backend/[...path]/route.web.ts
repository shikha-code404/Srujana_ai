import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { backendUrl, isSameOrigin, TOKEN_COOKIE } from "@/lib/session";

/** Forwards /api/backend/api/v1/* to the backend, adding the token from the cookie. */
async function forward(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path;
  const safe = path.every((part) => /^[A-Za-z0-9_-]+$/.test(part));
  if (!safe || path[0] !== "api" || path[1] !== "v1") {
    return NextResponse.json({ detail: "Not found" }, { status: 404 });
  }
  if (request.method !== "GET" && !isSameOrigin(request)) {
    return NextResponse.json({ detail: "Forbidden" }, { status: 403 });
  }

  const jar = await cookies();
  const token = jar.get(TOKEN_COOKIE)?.value;
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const type = request.headers.get("content-type");
  if (type) headers.set("Content-Type", type);

  let upstream: Response;
  try {
    upstream = await fetch(`${backendUrl()}/${path.join("/")}${request.nextUrl.search}`, {
      method: request.method,
      headers,
      body: request.method === "GET" ? undefined : await request.text(),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ detail: "The backend is not reachable" }, { status: 502 });
  }
  if (upstream.status === 401) jar.delete(TOKEN_COOKIE);
  return new NextResponse(await upstream.text(), {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json" },
  });
}

export const GET = forward;
export const POST = forward;
