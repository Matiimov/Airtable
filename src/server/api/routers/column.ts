import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

// Column router
export const columnRouter = createTRPCRouter({
  // Get all columns for a specific table
  getByTableId: protectedProcedure
    .input(z.object({ tableId: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.db.column.findMany({
        where: { tableId: input.tableId },
        orderBy: { createdAt: "asc" },
      });
    }),

  // Create a new column
  create: protectedProcedure
    .input(
      z.object({
        tableId: z.string(),
        name: z.string().min(1).optional(),
        type: z.enum(["text", "number"]).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return ctx.db.column.create({
        data: {
          tableId: input.tableId,
          name: input.name ?? `Column ${Date.now()}`,
          type: input.type ?? "text",
        },
      });
    }),

  // Update a column
  update: protectedProcedure
    .input(
      z
        .object({
          columnId: z.string(),
          name: z.string().min(1).optional(),
          type: z.enum(["text", "number"]).optional(),
        })
        .refine(
          (payload) => payload.name !== undefined || payload.type !== undefined,
          { message: "Nothing to update" },
        ),
    )
    .mutation(async ({ ctx, input }) => {
      return ctx.db.column.update({
        where: { id: input.columnId },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.type ? { type: input.type } : {}),
        },
      });
    }),
});
