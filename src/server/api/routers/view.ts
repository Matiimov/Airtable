import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

const ViewConfigSchema = z.object({
  hiddenColumnIds: z.array(z.string()).default([]),
  filters: z
    .array(
      z.object({
        columnId: z.string(),
        operator: z.string(),
        value: z.string(),
        join: z.enum(["and", "or"]).optional(),
      }),
    )
    .optional(),
  sortBy: z
    .array(
      z.object({
        columnId: z.string(),
        direction: z.enum(["asc", "desc"]),
      }),
    )
    .optional(),
});

export const viewRouter = createTRPCRouter({
  listByTableId: protectedProcedure
    .input(z.object({ tableId: z.string() }))
    .query(async ({ ctx, input }) => {
      const table = await ctx.db.table.findFirst({
        where: { id: input.tableId, base: { userId: ctx.session.user.id } },
        select: { id: true },
      });
      if (!table) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Table not found" });
      }

      const views = await ctx.db.view.findMany({
        where: { tableId: input.tableId },
        orderBy: { createdAt: "asc" },
      });

      return views.map((view) => {
        const parsed = ViewConfigSchema.safeParse(view.config ?? {});
        return { ...view, config: parsed.success ? parsed.data : { hiddenColumnIds: [] } };
      });
    }),

  getOrCreateDefaultByTableId: protectedProcedure
    .input(z.object({ tableId: z.string() }))
    .query(async ({ ctx, input }) => {
      const table = await ctx.db.table.findFirst({
        where: { id: input.tableId, base: { userId: ctx.session.user.id } },
        select: { id: true },
      });
      if (!table) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Table not found" });
      }

      const existing = await ctx.db.view.findFirst({
        where: { tableId: input.tableId },
      });

      if (existing) {
        const parsed = ViewConfigSchema.safeParse(existing.config ?? {});
        return { ...existing, config: parsed.success ? parsed.data : { hiddenColumnIds: [] } };
      }

      const created = await ctx.db.view.create({
        data: {
          name: "Grid view",
          tableId: input.tableId,
          config: { hiddenColumnIds: [] },
        },
      });
      return created;
    }),

  setHiddenColumns: protectedProcedure
    .input(
      z.object({
        viewId: z.string(),
        hiddenColumnIds: z.array(z.string()),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const view = await ctx.db.view.findFirst({
        where: { id: input.viewId, table: { base: { userId: ctx.session.user.id } } },
        select: { id: true, config: true },
      });
      if (!view) {
        throw new TRPCError({ code: "NOT_FOUND", message: "View not found" });
      }

      // Merge hiddenColumnIds into the existing config instead of wiping filters/sorts
      const parsed = ViewConfigSchema.safeParse(view.config ?? {});
      const merged = {
        hiddenColumnIds: input.hiddenColumnIds,
        filters: parsed.success ? parsed.data.filters : undefined,
        sortBy: parsed.success ? parsed.data.sortBy : undefined,
      } satisfies z.infer<typeof ViewConfigSchema>;

      const updated = await ctx.db.view.update({
        where: { id: input.viewId },
        data: { config: merged },
      });
      return updated;
    }),

  updateConfig: protectedProcedure
    .input(
      z.object({
        viewId: z.string(),
        config: ViewConfigSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const view = await ctx.db.view.findFirst({
        where: { id: input.viewId, table: { base: { userId: ctx.session.user.id } } },
        select: { id: true },
      });
      if (!view) {
        throw new TRPCError({ code: "NOT_FOUND", message: "View not found" });
      }

      const updated = await ctx.db.view.update({
        where: { id: input.viewId },
        data: { config: input.config },
      });
      return updated;
    }),

  create: protectedProcedure
    .input(
      z.object({
        tableId: z.string(),
        name: z.string(),
        config: ViewConfigSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const table = await ctx.db.table.findFirst({
        where: { id: input.tableId, base: { userId: ctx.session.user.id } },
        select: { id: true },
      });
      if (!table) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Table not found" });
      }

      const created = await ctx.db.view.create({
        data: {
          name: input.name,
          tableId: input.tableId,
          config: input.config ?? { hiddenColumnIds: [] },
        },
      });
      return created;
    }),
});
