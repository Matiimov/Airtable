/**
 * TL;DR - This is where all the tRPC server stuff is created and plugged in.
 */

import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";

import { auth } from "@/server/auth";
import { db } from "@/server/db";

/**
 * 1. CONTEXT
 *
 * This function creates the "context" that every tRPC request will use.
 *
 * Think of the context as a shared toolbox for API routes — it gives
 * each procedure access to things like:
 *  - The database client (`db`)
 *  - The current user's session (`session`)
 *  - The request headers (`headers`)
 *
 * When a tRPC request comes in, this function runs first. It:
 *   1. Checks who the user is by calling `auth()`
 *   2. Adds the database connection
 *   3. Passes through the incoming request headers
 *
 * The result is an object that tRPC injects into every procedure as `context`,
 * so you can easily do things like `ctx.db.user.findMany()` or
 * `ctx.session?.user`.
 *
 * @see https://trpc.io/docs/server/context
 */
export const createTRPCContext = async (opts: { headers: Headers }) => {
  const session = await auth();

  return {
    db,
    session,
    ...opts,
  };
};

/**
 * 2. INITIALIZATION
 *
 * Sets up the main tRPC instance for the backend.
 * - Connects the shared context (database, session, etc.) so every procedure can use it.
 * - Uses `superjson` to safely serialize complex data types between server and client.
 * - Adds a custom error formatter to handle Zod validation errors cleanly, so the frontend
 *   receives structured type-safe error data.
 */
const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

/**
 * Create a server-side caller.
 *
 * @see https://trpc.io/docs/server/server-side-calls
 */
export const createCallerFactory = t.createCallerFactory;

/**
 * 3. ROUTER & PROCEDURE (THE IMPORTANT BIT)
 *
 * These are the pieces you use to build your tRPC API. You should import these a lot in the
 * "/src/server/api/routers" directory.
 */

/**
 * This is how you create new routers and sub-routers in your tRPC API.
 *
 * @see https://trpc.io/docs/router
 */
export const createTRPCRouter = t.router;

/**
 * Middleware for timing procedure execution and adding an artificial delay in development.
 *
 * It can help catch unwanted waterfalls by simulating
 * network latency that would occur in production but not in local development.
 */
const timingMiddleware = t.middleware(async ({ next, path }) => {
  const start = Date.now();

  if (t._config.isDev) {
    // artificial delay in dev
    const waitMs = Math.floor(Math.random() * 400) + 100;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }

  const result = await next();

  const end = Date.now();
  console.log(`[TRPC] ${path} took ${end - start}ms to execute`);

  return result;
});

/**
 * Public (unauthenticated) procedure
 *
 * This is the base piece used to build new queries and mutations on tRPC API. It does not
 * guarantee that a user querying is authorized, but you can still access user session data if they
 * are logged in.
 */
export const publicProcedure = t.procedure.use(timingMiddleware);

/**
 * Protected (authenticated) procedure
 *
 * If you want a query or mutation to ONLY be accessible to logged in users, use this. It verifies
 * the session is valid and guarantees `ctx.session.user` is not null.
 *
 * @see https://trpc.io/docs/procedures
 */
export const protectedProcedure = t.procedure
  .use(timingMiddleware)
  .use(({ ctx, next }) => {
    const session = ctx.session;
    if (!session?.user) {
      throw new TRPCError({ code: "UNAUTHORIZED" });
    }
    return next({
      ctx: {
        ...ctx,
        // ensure session is non-nullable downstream
        session: { ...session, user: session.user },
      } as typeof ctx & {
        session: NonNullable<typeof ctx.session>;
      },
    });
  });
