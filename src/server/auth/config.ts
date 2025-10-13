import { PrismaAdapter } from "@auth/prisma-adapter";
import { NextResponse } from "next/server";
import { type DefaultSession, type NextAuthConfig } from "next-auth";
import GoogleProvider from "next-auth/providers/google";

import { env } from "@/env";
import { db } from "@/server/db";

/**
 * Module augmentation for `next-auth` types. Allows us to add custom properties to the `session`
 * object and keep type safety.
 *
 * @see https://next-auth.js.org/getting-started/typescript#module-augmentation
 */
declare module "next-auth" {
  interface Session extends DefaultSession {
    user: {
      id: string;
      // ...other properties
      // role: UserRole;
    } & DefaultSession["user"];
  }

  // interface User {
  //   // ...other properties
  //   // role: UserRole;
  // }
}

const hasGoogleConfig = Boolean(
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET,
);

const providers: NextAuthConfig["providers"] = hasGoogleConfig
  ? [
      GoogleProvider({
        clientId: env.GOOGLE_CLIENT_ID!,
        clientSecret: env.GOOGLE_CLIENT_SECRET!,
        checks: ["state"],
      }),
    ]
  : [];

if (!hasGoogleConfig) {
  if (env.NODE_ENV === "production") {
    throw new Error(
      "Google authentication provider requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in production.",
    );
  }
  console.warn(
    "Google authentication provider is disabled because GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not set.",
  );
}

export const authConfig = {
  trustHost: true,
  secret: env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  providers,
  adapter: PrismaAdapter(db),
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  callbacks: {
    authorized({ auth, request }) {
      const isLoggedIn = !!auth?.user;
      const isLoginPage = request.nextUrl.pathname.startsWith("/login");

      if (isLoginPage) {
        if (isLoggedIn) {
          return NextResponse.redirect(new URL("/", request.nextUrl));
        }
        return true;
      }

      if (!isLoggedIn) {
        const loginUrl = new URL("/login", request.nextUrl);
        loginUrl.searchParams.set(
          "callbackUrl",
          request.nextUrl.pathname + request.nextUrl.search,
        );
        return NextResponse.redirect(loginUrl);
      }

      return true;
    },
    async session({ session, token }) {
      if (session.user && token?.sub) {
        session.user.id = token.sub;
        if (typeof token.email === "string") {
          session.user.email = token.email;
        }
        if (typeof token.picture === "string" && !session.user.image) {
          session.user.image = token.picture;
        }
      }
      return session;
    },
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.email = user.email;
        token.picture = user.image;
      }
      return token;
    },
  },
} satisfies NextAuthConfig;
