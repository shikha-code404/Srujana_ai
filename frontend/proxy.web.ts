import { NextResponse, type NextRequest } from "next/server";
import { homeFor, readToken, TOKEN_COOKIE } from "@/lib/session";

/** Sends visitors to the login page, and each role to its own area. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = readToken(request.cookies.get(TOKEN_COOKIE)?.value);

  if (!session) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }
  const home = homeFor(session.role);
  if (pathname !== home && !pathname.startsWith(`${home}/`)) {
    return NextResponse.redirect(new URL(home, request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/owner/:path*", "/operator/:path*", "/planner/:path*"] };
