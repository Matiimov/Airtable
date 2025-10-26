import { Prisma } from "@prisma/client";
import { faker } from "@faker-js/faker";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

const isJsonObject = (value: Prisma.JsonValue): value is Prisma.JsonObject =>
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
        cursor: z.string().optional(),
        limit: z.number().int().min(1).max(2000).optional(),
        sortBy: z
          .array(
            z.object({
              columnId: z.string(),
              direction: z.enum(["asc", "desc"]),
            }),
          )
          .optional(),
        filters: z
          .array(
            z.object({
              columnId: z.string(),
              op: z.enum([
                "eq",
                "neq",
                "contains",
                "not_contains",
                "gt",
                "gte",
                "lt",
                "lte",
                "is_empty",
                "is_not_empty",
              ]),
              value: z.union([z.string(), z.number(), z.boolean()]).optional(),
              join: z.enum(["and", "or"]).optional(),
            }),
          )
          .optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const startTime = performance.now();
      const limit = input.limit ?? 50; // Aggressive reduction for better performance

      // Resolve column types for sorting/filters to build correct SQL expressions
      const neededColumnIds = Array.from(
        new Set([
          ...(input.sortBy?.map((s) => s.columnId) ?? []),
          ...(input.filters?.map((f) => f.columnId) ?? []),
        ]),
      );
      const typeMap = new Map<string, "text" | "number">();
      if (neededColumnIds.length > 0) {
        const cols = await ctx.db.column.findMany({
          where: { id: { in: neededColumnIds } },
          select: { id: true, type: true },
        });
        for (const c of cols) typeMap.set(c.id, c.type);
      }

      const colExpr = (colId: string) => {
        const t = typeMap.get(colId) ?? "text";
        if (t === "number") {
          return Prisma.sql`NULLIF(("data"->>${colId}), '')::double precision`;
        }
        return Prisma.sql`("data"->>${colId})`;
      };

      const filtersCondition = (() => {
        if (!input.filters || input.filters.length === 0) return Prisma.empty;
        const toClause = (f: (typeof input.filters)[number]) => {
          const cId = f.columnId;
          const expr = colExpr(cId);
          switch (f.op) {
            case "eq": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} = ${v}`;
            }
            case "neq": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} <> ${v}`;
            }
            case "contains": {
              const pattern = `%${String(f.value ?? "").replace(/[%_]/g, "\\$&")}%`;
              return Prisma.sql`("data"->>${cId}) ILIKE ${pattern} ESCAPE '\\'`;
            }
            case "not_contains": {
              const pattern = `%${String(f.value ?? "").replace(/[%_]/g, "\\$&")}%`;
              return Prisma.sql`NOT (("data"->>${cId}) ILIKE ${pattern} ESCAPE '\\')`;
            }
            case "gt": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} > ${v}`;
            }
            case "gte": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} >= ${v}`;
            }
            case "lt": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} < ${v}`;
            }
            case "lte": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} <= ${v}`;
            }
            case "is_empty":
              return Prisma.sql`NOT ("data" ? ${cId}) OR ("data"->>${cId}) = ''`;
            case "is_not_empty":
              return Prisma.sql`("data" ? ${cId}) AND ("data"->>${cId}) <> ''`;
          }
        };
        const parts = input.filters
          .map((f) => ({ join: f.join, clause: toClause(f) }))
          .filter(
            (p): p is { join: "and" | "or" | undefined; clause: Prisma.Sql } =>
              Boolean(p.clause),
          );
        if (parts.length === 0) return Prisma.empty;
        let combined = parts[0]!.clause;
        for (let i = 1; i < parts.length; i++) {
          const join = parts[i]!.join ?? "and";
          const clause = parts[i]!.clause;
          combined = Prisma.sql`(${combined}) ${
            join === "or" ? Prisma.sql`OR` : Prisma.sql`AND`
          } (${clause})`;
        }
        return Prisma.sql`AND ${combined}`;
      })();

      // Unified keyset pagination for both sorted and unsorted queries
      if (input.sortBy && input.sortBy.length > 0) {
        const cursorCondition = input.cursor
          ? Prisma.sql`AND "id" > ${input.cursor}`
          : Prisma.empty;

        // Build optimized ORDER BY clause with JSONB expressions
        const orderByClauses = input.sortBy.map((sort) => {
          const sortDirection = sort.direction === "asc" ? "ASC" : "DESC";
          const expr = colExpr(sort.columnId);
          return Prisma.sql`${expr} ${Prisma.raw(sortDirection)} NULLS LAST`;
        });

        const orderByClause = Prisma.sql`ORDER BY ${Prisma.join(orderByClauses, ", ")}, "tableId", "id"`;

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
            ${cursorCondition}
            ${filtersCondition}
          ${orderByClause}
          LIMIT ${Prisma.raw(String(limit + 1))}
        `);

        let nextCursor: string | undefined;
        if (rows.length > limit) {
          const nextItem = rows.pop();
          nextCursor = nextItem?.id;
        }

        const duration = performance.now() - startTime;
        // Sample 5% of production requests for real-world metrics
        const shouldLog =
          process.env.NODE_ENV !== "production" || Math.random() < 0.05;
        if (shouldLog) {
          const payloadSize = JSON.stringify(rows).length;
          console.log(
            `[PERF] getByTableIdInfinite (sorted): ${duration.toFixed(2)}ms, ${rows.length} rows, ${(payloadSize / 1024).toFixed(1)}KB payload`,
          );
        }

        return {
          items: rows,
          nextCursor,
        };
      }

      // Optimized default query using tableId + id keyset pagination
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
          ${input.cursor ? Prisma.sql`AND "id" > ${input.cursor}` : Prisma.empty}
          ${filtersCondition}
        ORDER BY "tableId", "id"
        LIMIT ${Prisma.raw(String(limit + 1))}
      `);

      let nextCursor: string | undefined;
      if (rows.length > limit) {
        const nextItem = rows.pop();
        nextCursor = nextItem?.id;
      }

      const duration = performance.now() - startTime;
      // Sample 5% of production requests for real-world metrics
      const shouldLog =
        process.env.NODE_ENV !== "production" || Math.random() < 0.05;
      if (shouldLog) {
        const payloadSize = JSON.stringify(rows).length;
        console.log(
          `[PERF] getByTableIdInfinite (default): ${duration.toFixed(2)}ms, ${rows.length} rows, ${(payloadSize / 1024).toFixed(1)}KB payload`,
        );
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
        cursor: z.string().optional(),
        limit: z.number().int().min(1).max(2000).optional(),
        sortBy: z
          .array(
            z.object({
              columnId: z.string(),
              direction: z.enum(["asc", "desc"]),
            }),
          )
          .optional(),
        filters: z
          .array(
            z.object({
              columnId: z.string(),
              op: z.enum([
                "eq",
                "neq",
                "contains",
                "not_contains",
                "gt",
                "gte",
                "lt",
                "lte",
                "is_empty",
                "is_not_empty",
              ]),
              value: z.union([z.string(), z.number(), z.boolean()]).optional(),
              join: z.enum(["and", "or"]).optional(),
            }),
          )
          .optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const startTime = performance.now();
      const limit = input.limit ?? 50; // Aggressive reduction for better performance
      const searchTerm = `%${input.query.replace(/[%_]/g, "\\$&")}%`;

      // Fixed keyset pagination cursor
      const cursorCondition = input.cursor
        ? Prisma.sql`AND "id" > ${input.cursor}`
        : Prisma.empty;

      // Resolve column types for sorting/filters
      const neededColumnIds = Array.from(
        new Set([
          ...(input.sortBy?.map((s) => s.columnId) ?? []),
          ...(input.filters?.map((f) => f.columnId) ?? []),
        ]),
      );
      const typeMap = new Map<string, "text" | "number">();
      if (neededColumnIds.length > 0) {
        const cols = await ctx.db.column.findMany({
          where: { id: { in: neededColumnIds } },
          select: { id: true, type: true },
        });
        for (const c of cols) typeMap.set(c.id, c.type);
      }
      const colExpr = (colId: string) => {
        const t = typeMap.get(colId) ?? "text";
        if (t === "number") {
          return Prisma.sql`NULLIF(("data"->>${colId}), '')::double precision`;
        }
        return Prisma.sql`("data"->>${colId})`;
      };
      const filtersCondition = (() => {
        if (!input.filters || input.filters.length === 0) return Prisma.empty;
        const toClause = (f: (typeof input.filters)[number]) => {
          const cId = f.columnId;
          const expr = colExpr(cId);
          switch (f.op) {
            case "eq": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} = ${v}`;
            }
            case "neq": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} <> ${v}`;
            }
            case "contains": {
              const pattern = `%${String(f.value ?? "").replace(/[%_]/g, "\\$&")}%`;
              return Prisma.sql`("data"->>${cId}) ILIKE ${pattern} ESCAPE '\\'`;
            }
            case "not_contains": {
              const pattern = `%${String(f.value ?? "").replace(/[%_]/g, "\\$&")}%`;
              return Prisma.sql`NOT (("data"->>${cId}) ILIKE ${pattern} ESCAPE '\\')`;
            }
            case "gt": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} > ${v}`;
            }
            case "gte": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} >= ${v}`;
            }
            case "lt": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} < ${v}`;
            }
            case "lte": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} <= ${v}`;
            }
            case "is_empty":
              return Prisma.sql`NOT ("data" ? ${cId}) OR ("data"->>${cId}) = ''`;
            case "is_not_empty":
              return Prisma.sql`("data" ? ${cId}) AND ("data"->>${cId}) <> ''`;
          }
        };
        const parts = input.filters
          .map((f) => ({ join: f.join, clause: toClause(f) }))
          .filter(
            (p): p is { join: "and" | "or" | undefined; clause: Prisma.Sql } =>
              Boolean(p.clause),
          );
        if (parts.length === 0) return Prisma.empty;
        let combined = parts[0]!.clause;
        for (let i = 1; i < parts.length; i++) {
          const join = parts[i]!.join ?? "and";
          const clause = parts[i]!.clause;
          combined = Prisma.sql`(${combined}) ${join === "or" ? Prisma.sql`OR` : Prisma.sql`AND`} (${clause})`;
        }
        return Prisma.sql`AND ${combined}`;
      })();

      // Build ORDER BY clause based on sorting
      const orderByClause =
        input.sortBy && input.sortBy.length > 0
          ? Prisma.sql`ORDER BY ${Prisma.join(
              input.sortBy.map((sort) => {
                const sortDirection = sort.direction === "asc" ? "ASC" : "DESC";
                const expr = colExpr(sort.columnId);
                return Prisma.sql`${expr} ${Prisma.raw(sortDirection)} NULLS LAST`;
              }),
              ", ",
            )}, "tableId", "id"`
          : Prisma.sql`ORDER BY "tableId", "id"`;

      // Use ILIKE search with proper table filtering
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
          AND ("data"::text) ILIKE ${searchTerm} ESCAPE '\\'
          ${cursorCondition}
          ${filtersCondition}
        ${orderByClause}
        LIMIT ${Prisma.raw(String(limit + 1))}
      `);

      let nextCursor: string | undefined;
      if (rows.length > limit) {
        const nextItem = rows.pop();
        nextCursor = nextItem?.id;
      }

      const duration = performance.now() - startTime;
      // Sample 5% of production requests for real-world metrics
      const shouldLog =
        process.env.NODE_ENV !== "production" || Math.random() < 0.05;
      if (shouldLog) {
        const payloadSize = JSON.stringify(rows).length;
        console.log(
          `[PERF] searchRows: ${duration.toFixed(2)}ms, ${rows.length} rows, ${(payloadSize / 1024).toFixed(1)}KB payload, query: "${input.query}"`,
        );
      }

      return { items: rows, nextCursor };
    }),

  // Count rows matching optional filters and optional global search
  count: protectedProcedure
    .input(
      z.object({
        tableId: z.string(),
        query: z.string().optional(),
        filters: z
          .array(
            z.object({
              columnId: z.string(),
              op: z.enum([
                "eq",
                "neq",
                "contains",
                "not_contains",
                "gt",
                "gte",
                "lt",
                "lte",
                "is_empty",
                "is_not_empty",
              ]),
              value: z.union([z.string(), z.number(), z.boolean()]).optional(),
              join: z.enum(["and", "or"]).optional(),
            }),
          )
          .optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const neededColumnIds = Array.from(
        new Set([...(input.filters?.map((f) => f.columnId) ?? [])]),
      );
      const typeMap = new Map<string, "text" | "number">();
      if (neededColumnIds.length > 0) {
        const cols = await ctx.db.column.findMany({
          where: { id: { in: neededColumnIds } },
          select: { id: true, type: true },
        });
        for (const c of cols) typeMap.set(c.id, c.type);
      }

      const colExpr = (colId: string) => {
        const t = typeMap.get(colId) ?? "text";
        if (t === "number") {
          return Prisma.sql`NULLIF(("data"->>${colId}), '')::double precision`;
        }
        return Prisma.sql`("data"->>${colId})`;
      };

      const filtersCondition = (() => {
        if (!input.filters || input.filters.length === 0) return Prisma.empty;
        const toClause = (f: (typeof input.filters)[number]) => {
          const cId = f.columnId;
          const expr = colExpr(cId);
          switch (f.op) {
            case "eq": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} = ${v}`;
            }
            case "neq": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} <> ${v}`;
            }
            case "contains": {
              const pattern = `%${String(f.value ?? "").replace(/[%_]/g, "\\$&")}%`;
              return Prisma.sql`("data"->>${cId}) ILIKE ${pattern} ESCAPE '\\'`;
            }
            case "not_contains": {
              const pattern = `%${String(f.value ?? "").replace(/[%_]/g, "\\$&")}%`;
              return Prisma.sql`NOT (("data"->>${cId}) ILIKE ${pattern} ESCAPE '\\')`;
            }
            case "gt": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} > ${v}`;
            }
            case "gte": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} >= ${v}`;
            }
            case "lt": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} < ${v}`;
            }
            case "lte": {
              const v = f.value;
              if (
                typeof v !== "string" &&
                typeof v !== "number" &&
                typeof v !== "boolean"
              )
                return null;
              return Prisma.sql`${expr} <= ${v}`;
            }
            case "is_empty":
              return Prisma.sql`NOT ("data" ? ${cId}) OR ("data"->>${cId}) = ''`;
            case "is_not_empty":
              return Prisma.sql`("data" ? ${cId}) AND ("data"->>${cId}) <> ''`;
          }
        };
        const parts = input.filters
          .map((f) => ({ join: f.join, clause: toClause(f) }))
          .filter(
            (p): p is { join: "and" | "or" | undefined; clause: Prisma.Sql } =>
              Boolean(p.clause),
          );
        if (parts.length === 0) return Prisma.empty;
        let combined = parts[0]!.clause;
        for (let i = 1; i < parts.length; i++) {
          const join = parts[i]!.join ?? "and";
          const clause = parts[i]!.clause;
          combined = Prisma.sql`(${combined}) ${
            join === "or" ? Prisma.sql`OR` : Prisma.sql`AND`
          } (${clause})`;
        }
        return Prisma.sql`AND ${combined}`;
      })();

      const searchCondition = (() => {
        if (!input.query || input.query.length === 0) return Prisma.empty;
        const term = `%${input.query.replace(/[%_]/g, "\\$&")}%`;
        return Prisma.sql`AND ("data"::text) ILIKE ${term} ESCAPE '\\'`;
      })();

      const rows = await ctx.db.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint as count
        FROM "Row"
        WHERE "tableId" = ${input.tableId}
          ${searchCondition}
          ${filtersCondition}
      `);
      const countBig = rows[0]?.count ?? 0n;
      const count = Number(countBig);
      return { count } as const;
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

      // Build Faker-based generators for realistic data
      type GenFn = () => Prisma.InputJsonValue;
      const generators = new Map<string, GenFn>();
      for (const column of table.columns) {
        const name = (column.name || "").toLowerCase().trim();
        let gen: GenFn;
        if (column.type === "number") {
          if (name.includes("phone")) {
            gen = () =>
              faker.number.int({ min: 4_000_000_000, max: 4_999_999_999 });
          } else if (/(age|qty|quantity|score|count)/.test(name)) {
            gen = () => faker.number.int({ min: 0, max: 100 });
          } else if (/(price|amount|total|salary|cost)/.test(name)) {
            gen = () => faker.number.int({ min: 10, max: 10_000 });
          } else {
            gen = () => faker.number.int({ min: 0, max: 10_000 });
          }
        } else {
          if (/^first\s*name$/.test(name)) {
            gen = () => faker.person.firstName();
          } else if (/^last\s*name$/.test(name)) {
            gen = () => faker.person.lastName();
          } else if (name.includes("name")) {
            gen = () => faker.person.fullName();
          } else if (/(email)/.test(name)) {
            gen = () => faker.internet.email();
          } else if (/(phone|mobile|tel)/.test(name)) {
            gen = () => faker.phone.number();
          } else if (/(address|street)/.test(name)) {
            gen = () => faker.location.streetAddress();
          } else if (/(city)/.test(name)) {
            gen = () => faker.location.city();
          } else if (/(state|province|region)/.test(name)) {
            gen = () => faker.location.state();
          } else if (/(country)/.test(name)) {
            gen = () => faker.location.country();
          } else if (/(zip|postal)/.test(name)) {
            gen = () => faker.location.zipCode();
          } else if (/(company|organization|organisation|org)/.test(name)) {
            gen = () => faker.company.name();
          } else if (/(title|job)/.test(name)) {
            gen = () => faker.person.jobTitle();
          } else if (/(website|url|link)/.test(name)) {
            gen = () => faker.internet.url();
          } else if (/(comment|note|description|bio|about)/.test(name)) {
            gen = () => faker.lorem.sentence();
          } else if (/(id|uuid)/.test(name)) {
            gen = () => faker.string.uuid();
          } else {
            gen = () => faker.lorem.words({ min: 2, max: 5 });
          }
        }
        generators.set(column.id, gen);
      }

      const batchSize = 10000;
      let created = 0;

      for (let offset = 0; offset < rowCount; offset += batchSize) {
        const size = Math.min(batchSize, rowCount - offset);
        const batch: Array<{
          tableId: string;
          data: Record<string, Prisma.InputJsonValue>;
        }> = [];

        for (let i = 0; i < size; i++) {
          const data: Record<string, Prisma.InputJsonValue> = {};
          for (const column of table.columns) {
            const gen = generators.get(column.id);
            if (gen) {
              data[column.id] = gen();
            }
          }
          batch.push({ tableId: table.id, data });
        }

        const result = await ctx.db.row.createMany({ data: batch });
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
          type: true,
        },
      });

      if (!column || column.tableId !== row.tableId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Column does not belong to this table",
        });
      }

      // Validate number column types
      if (column.type === "number" && input.value !== null) {
        const numValue =
          typeof input.value === "string"
            ? parseFloat(input.value)
            : input.value;
        if (typeof numValue !== "number" || isNaN(numValue)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Please enter a number",
          });
        }
      }

      const currentData: Prisma.JsonObject = isJsonObject(row.data)
        ? row.data
        : {};
      const nextData: Prisma.JsonObject = { ...currentData };

      if (input.value === null) {
        delete nextData[input.columnId];
      } else {
        // Convert string numbers to actual numbers for number columns
        if (column.type === "number" && typeof input.value === "string") {
          nextData[input.columnId] = parseFloat(input.value);
        } else {
          nextData[input.columnId] = input.value;
        }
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
