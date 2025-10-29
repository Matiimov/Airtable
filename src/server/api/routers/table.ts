import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import {
  DEFAULT_COLUMNS,
  buildEmptyRows,
} from "@/server/api/lib/default-table";

// Table router
export const tableRouter = createTRPCRouter({
  // Gets all tables for the given base, ordered by when they were created
  getByBaseId: protectedProcedure
    .input(z.object({ baseId: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.db.table.findMany({
        where: { baseId: input.baseId },
        orderBy: { createdAt: "asc" },
      });
    }),

  // Gets the count of rows for the given table
  getRowCount: protectedProcedure
    .input(z.object({ tableId: z.string() }))
    .query(async ({ ctx, input }) => {
      const count = await ctx.db.row.count({
        where: { tableId: input.tableId },
      });
      return { count } as const;
    }),

  // Creates a new table with default columns and rows
  create: protectedProcedure
    .input(z.object({ baseId: z.string(), name: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      return await ctx.db.$transaction(async (tx) => {
        const newTable = await tx.table.create({
          data: { name: input.name, baseId: input.baseId },
        });

        await tx.column.createMany({
          data: DEFAULT_COLUMNS.map((c) => ({ ...c, tableId: newTable.id })),
        });

        const emptyRows = buildEmptyRows(newTable.id, 3);
        await tx.row.createMany({ data: emptyRows });

        return newTable;
      });
    }),
});
