import { NextResponse } from "next/server";
import { auth } from "@/server/auth";

const LOGIN_PATH = "/login";

export default auth((request) => {
  const { pathname, search } = request.nextUrl;
  if (!request.auth) {
    const loginUrl = new URL(LOGIN_PATH, request.url);
    loginUrl.searchParams.set("callbackUrl", pathname + search);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
});

export const config = { matcher: ["/", "/base/:path*"] };
