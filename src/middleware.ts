export { auth as default } from "@/server/auth";

export const config = {
  matcher: ["/", "/base/:path*", "/table/:path*"],
};
