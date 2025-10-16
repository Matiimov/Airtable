import { Prisma } from "@prisma/client";
import { faker } from "@faker-js/faker";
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

  getByTableIdInfinite: protectedProcedure
    .input(
      z.object({
        tableId: z.string(),
        cursor: z.string().cuid().optional(),
        limit: z.number().int().min(1).max(5_000).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const limit = input.limit ?? 1_000;

      const rows = await ctx.db.row.findMany({
        where: { tableId: input.tableId },
        orderBy: { createdAt: "asc" },
        take: limit + 1,
        ...(input.cursor
          ? {
              cursor: { id: input.cursor },
              skip: 1,
            }
          : {}),
      });

      let nextCursor: string | undefined;
      if (rows.length > limit) {
        const nextItem = rows.pop();
        nextCursor = nextItem?.id;
      }

      return {
        items: rows,
        nextCursor,
      };
    }),

  searchRows: protectedProcedure
    .input(
      z.object({
        tableId: z.string(),
        query: z.string().min(1),
        cursor: z
          .object({
            id: z.string(),
            createdAt: z.date(),
          })
          .optional(),
        limit: z.number().int().min(1).max(5_000).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const limit = input.limit ?? 1_000;
      const searchTerm = `%${input.query.replace(/[%_]/g, "\\$&")}%`;

      const cursorCondition = input.cursor
        ? Prisma.sql`
            AND (
              "createdAt" > ${input.cursor.createdAt}
              OR ("createdAt" = ${input.cursor.createdAt} AND "id" > ${input.cursor.id})
            )
          `
        : Prisma.empty;

      const rows = await ctx.db.$queryRaw<
        Array<{
          id: string;
          tableId: string;
          data: Prisma.JsonValue;
          createdAt: Date;
          updatedAt: Date;
        }>
      >(Prisma.sql`
        SELECT "id", "tableId", "data", "createdAt", "updatedAt"
        FROM "Row"
        WHERE "tableId" = ${input.tableId}
          AND "data"::text ILIKE ${searchTerm} ESCAPE '\\'
          ${cursorCondition}
        ORDER BY "createdAt" ASC, "id" ASC
        LIMIT ${Prisma.raw(String(limit + 1))}
      `);

      let nextCursor: { id: string; createdAt: Date } | undefined;
      if (rows.length > limit) {
        const nextItem = rows.pop();
        if (nextItem) {
          nextCursor = { id: nextItem.id, createdAt: nextItem.createdAt };
        }
      }

      return { items: rows, nextCursor };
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

  generateBulk: protectedProcedure
    .input(
      z.object({
        tableId: z.string(),
        rowCount: z.number().int().min(1).max(100_000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const table = await ctx.db.table.findFirst({
        where: {
          id: input.tableId,
          base: {
            userId: ctx.session.user.id,
          },
        },
        include: {
          columns: true,
        },
      });

      if (!table) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Table not found" });
      }

      const rowCount = input.rowCount ?? 100_000;
      if (table.columns.length === 0) {
        return { created: 0 };
      }

      const batchSize = 1_000;
      let created = 0;

      for (let offset = 0; offset < rowCount; offset += batchSize) {
        const size = Math.min(batchSize, rowCount - offset);
        const batch = Array.from({ length: size }).map(() => {
          const data: Record<string, Prisma.InputJsonValue> = {};
          for (const column of table.columns) {
            if (column.type === "number") {
              data[column.id] = faker.number.int({ min: 0, max: 10_000 });
            } else {
              data[column.id] = faker.lorem.words(3);
            }
          }
          return {
            tableId: table.id,
            data,
          };
        });

        const result = await ctx.db.row.createMany({
          data: batch,
        });
        created += result.count;
      }

      return { created };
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
