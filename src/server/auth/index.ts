import NextAuth from "next-auth";
import { cache } from "react";

import { authConfig } from "./config";

const { auth: baseAuth, handlers, signIn, signOut } = NextAuth(authConfig);

const getCachedAuth = cache(baseAuth);

export { baseAuth as auth, getCachedAuth, handlers, signIn, signOut };
