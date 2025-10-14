import type { Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

const isJsonObject = (
  value: Prisma.JsonValue,
): value is Prisma.JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const rowRouter = createTRPCRouter({
  getByTableId: protectedProcedure
    .input(z.object({ tableId: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.db.row.findMany({
        where: { tableId: input.tableId },
        orderBy: { createdAt: "asc" },
      });
    }),

  createEmptyRow: protectedProcedure
    .input(z.object({ tableId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      return ctx.db.row.create({
        data: {
          tableId: input.tableId,
          data: {},
        },
      });
    }),

  updateCell: protectedProcedure
    .input(
      z.object({
        rowId: z.string(),
        columnId: z.string(),
        value: z.union([z.string(), z.number()]).nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await ctx.db.row.findUnique({
        where: { id: input.rowId },
        select: {
          id: true,
          data: true,
          tableId: true,
          table: {
            select: {
              base: {
                select: {
                  userId: true,
                },
              },
            },
          },
        },
      });

      if (!row || row.table.base.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Row not found" });
      }

      const column = await ctx.db.column.findUnique({
        where: { id: input.columnId },
        select: {
          id: true,
          tableId: true,
        },
      });

      if (!column || column.tableId !== row.tableId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Column does not belong to this table",
        });
      }

      const currentData: Prisma.JsonObject = isJsonObject(row.data)
        ? row.data
        : {};
      const nextData: Prisma.JsonObject = { ...currentData };

      if (input.value === null) {
        delete nextData[input.columnId];
      } else {
        nextData[input.columnId] = input.value;
      }

      const updatedRow = await ctx.db.row.update({
        where: { id: input.rowId },
        data: {
          data: nextData,
        },
      });

      return updatedRow;
    }),
});
