import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE_NAME = "memo_session";

function getEdgeSecret(): Uint8Array | null {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) return null;
  return new TextEncoder().encode(secret);
}

async function hasValidSession(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const secret = getEdgeSecret();
  if (!token || !secret) return false;

  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"] });
    return (
      typeof payload.sub === "string" &&
      typeof payload.email === "string" &&
      typeof payload.name === "string" &&
      typeof payload.tv === "number" &&
      (payload.role === "ADMIN" || payload.role === "HRD")
    );
  } catch {
    return false;
  }
}

function clearCookieOnResponse(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/approve/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const hasCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  const authenticated = await hasValidSession(request);

  if (pathname === "/login") {
    if (searchParams.get("expired") === "1") {
      const res = NextResponse.next();
      if (hasCookie) clearCookieOnResponse(res);
      return res;
    }

    if (authenticated) {
      return NextResponse.redirect(new URL("/", request.url));
    }

    const res = NextResponse.next();
    if (hasCookie) clearCookieOnResponse(res);
    return res;
  }

  if (!authenticated) {
    const loginUrl = new URL(
      hasCookie ? "/login?expired=1" : "/login",
      request.url
    );
    const res = NextResponse.redirect(loginUrl);
    if (hasCookie) clearCookieOnResponse(res);
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/memos/:path*", "/master-data/:path*", "/settings/:path*"],
};
