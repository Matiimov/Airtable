import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

// View config zod-schema
const ViewConfigSchema = z.object({
  // List of hidden column IDs
  hiddenColumnIds: z.array(z.string()).default([]),
  // List of filters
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
  // List of sort rules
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
  // Gets all views for the given table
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

      // Fetch all views that belong to the given table.
      const views = await ctx.db.view.findMany({
        where: { tableId: input.tableId },
        orderBy: { createdAt: "asc" },
      });

      // Parse the config using the zod-schema.
      return views.map((view) => {
        const parsed = ViewConfigSchema.safeParse(view.config ?? {});
        return {
          ...view,
          config: parsed.success ? parsed.data : { hiddenColumnIds: [] },
        };
      });
    }),

  // Gets or creates the default view for the given table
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

      // Fetch the default view if it exists.
      const existing = await ctx.db.view.findFirst({
        where: { tableId: input.tableId },
      });

      // If the default view exists, return it.
      if (existing) {
        const parsed = ViewConfigSchema.safeParse(existing.config ?? {});
        return {
          ...existing,
          config: parsed.success ? parsed.data : { hiddenColumnIds: [] },
        };
      }

      // If the default view doesn't exist, create it.
      const created = await ctx.db.view.create({
        data: {
          name: "Grid view",
          tableId: input.tableId,
          config: { hiddenColumnIds: [] },
        },
      });
      return created;
    }),

  // Sets the hidden columns for the given view
  setHiddenColumns: protectedProcedure
    .input(
      z.object({
        viewId: z.string(),
        hiddenColumnIds: z.array(z.string()),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const view = await ctx.db.view.findFirst({
        where: {
          id: input.viewId,
          table: { base: { userId: ctx.session.user.id } },
        },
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

      // Update the view with the new config.
      const updated = await ctx.db.view.update({
        where: { id: input.viewId },
        data: { config: merged },
      });
      return updated;
    }),

  // Updates the config for the given view
  updateConfig: protectedProcedure
    .input(
      z.object({
        viewId: z.string(),
        config: ViewConfigSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const view = await ctx.db.view.findFirst({
        where: {
          id: input.viewId,
          table: { base: { userId: ctx.session.user.id } },
        },
        select: { id: true },
      });
      if (!view) {
        throw new TRPCError({ code: "NOT_FOUND", message: "View not found" });
      }

      // Update the view with the new config.
      const updated = await ctx.db.view.update({
        where: { id: input.viewId },
        data: { config: input.config },
      });
      return updated;
    }),

  // Creates a new view for the given table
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

      // Create the view.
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
