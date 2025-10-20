import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const LOGIN_PATH = "/login";

export async function middleware(request: NextRequest) {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  const secureCookie = request.cookies.get("__Secure-authjs.session-token");
  const insecureCookie = request.cookies.get("authjs.session-token");
  const nextAuthCookie = request.cookies.get(
    "__Secure-next-auth.session-token",
  );
  const legacyNextAuthCookie = request.cookies.get("next-auth.session-token");
  const cookieName =
    secureCookie?.name ??
    nextAuthCookie?.name ??
    legacyNextAuthCookie?.name ??
    insecureCookie?.name;

  const token = secret
    ? await getToken({ req: request, secret, cookieName })
    : null;

  const { pathname, search } = request.nextUrl;
  // console.log(
  //   "[middleware]",
  //   pathname,
  //   token ? "token" : "no-token",
  //   cookieName ?? "no-cookie",
  // );

  if (!token && !pathname.startsWith(LOGIN_PATH)) {
    const loginUrl = new URL(LOGIN_PATH, request.url);
    loginUrl.searchParams.set("callbackUrl", pathname + search);
    return NextResponse.redirect(loginUrl);
  }

  if (token && pathname.startsWith(LOGIN_PATH)) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/auth).*)"],
};
