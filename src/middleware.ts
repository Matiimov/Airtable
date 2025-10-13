export { default } from "next-auth/middleware";

export const config = {
  matcher: ["/", "/base/:path*", "/table/:path*"],
};
