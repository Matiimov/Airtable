import { TRPCError } from "@trpc/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import {
  DEFAULT_COLUMNS,
  buildEmptyRows,
} from "@/server/api/lib/default-table";

// Base router
export const baseRouter = createTRPCRouter({
  // Get all bases for the current user, newest first
  getAll: protectedProcedure.query(async ({ ctx }) => {
    const bases = await ctx.db.base.findMany({
      where: { userId: ctx.session.user.id },
      orderBy: { createdAt: "desc" },
    });
    return bases;
  }),

  // Create a new base
  create: protectedProcedure
    .input(z.object({ name: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      return await ctx.db.$transaction(async (tx) => {
        const sessionUserId = ctx.session.user.id;
        const owner = await tx.user.findUnique({
          where: { id: sessionUserId },
          select: { id: true },
        });

        // Check if the user exists
        if (!owner) {
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message:
              "Your account is out of sync. Please sign out and sign back in before creating a base.",
          });
        }

        // Create a new base
        const base = await tx.base.create({
          data: {
            name: input.name,
            userId: sessionUserId,
          },
        });

        // Create a default table
        const table = await tx.table.create({
          data: {
            name: "Table 1",
            baseId: base.id,
          },
        });

        // Create default columns
        await tx.column.createMany({
          data: DEFAULT_COLUMNS.map((column) => ({
            ...column,
            tableId: table.id,
          })),
        });

        // Create empty rows
        const emptyRows = buildEmptyRows(table.id, 3);
        await tx.row.createMany({ data: emptyRows });

        return base;
      });
    }),

  // Get a specific base by ID
  getById: protectedProcedure
    .input(z.object({ id: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const base = await ctx.db.base.findFirst({
        where: {
          id: input.id,
          userId: ctx.session.user.id,
        },
        include: {
          tables: {
            orderBy: { createdAt: "asc" },
          },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });
      return base;
    }),

  // Get the row count for a specific base
  getRowCount: protectedProcedure
    .input(z.object({ id: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const count = await ctx.db.row.count({
        where: {
          table: {
            base: { id: input.id, userId: ctx.session.user.id },
          },
        },
      });
      return { count };
    }),

  // Update the opened timestamp for a base when the user views it
  touchOpened: protectedProcedure
    .input(z.object({ id: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      // Use a raw update to set updatedAt = now() without changing other fields
      await ctx.db.$executeRaw(
        Prisma.sql`UPDATE "Base" SET "updatedAt" = NOW() WHERE "id" = ${input.id} AND "userId" = ${ctx.session.user.id}`,
      );
      return { ok: true } as const;
    }),
});
