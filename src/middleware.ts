import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

const LOGIN_PATH = "/login";

function detectCookieName(req: NextRequest): string | undefined {
  // Auth.js v5 and legacy names; prefer the one present on the request
  const candidates = [
    "__Secure-authjs.session-token",
    "authjs.session-token",
    "__Secure-next-auth.session-token",
    "next-auth.session-token",
  ];
  for (const name of candidates) {
    if (req.cookies.has(name)) return name;
  }
  return undefined;
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  const cookieName = detectCookieName(request);
  const token = secret
    ? await getToken(
        cookieName ? { req: request, secret, cookieName } : { req: request, secret },
      )
    : null;

  if (!token) {
    const loginUrl = new URL(LOGIN_PATH, request.url);
    loginUrl.searchParams.set("callbackUrl", pathname + search);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/", "/base/:path*"] };
