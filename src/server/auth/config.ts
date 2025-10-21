import { PrismaAdapter } from "@auth/prisma-adapter";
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
  logger: {
    error: (...args) => console.error("[next-auth][error]", ...args),
    warn: (...args) => console.warn("[next-auth][warn]", ...args),
    debug: (...args) => console.debug("[next-auth][debug]", ...args),
  },
  callbacks: {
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
  events: {
    async signIn({ user, account, isNewUser }) {
      console.info("[next-auth][event][signIn]", {
        userId: user?.id,
        accountProvider: account?.provider,
        isNewUser,
      });
    },
    async session({ session }) {
      console.info("[next-auth][event][session]", {
        userId: session?.user?.id ?? null,
      });
    },
  },
} satisfies NextAuthConfig;
