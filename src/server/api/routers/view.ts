import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

const ViewConfigSchema = z.object({
  hiddenColumnIds: z.array(z.string()).default([]),
});

export const viewRouter = createTRPCRouter({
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
        select: { id: true },
      });
      if (!view) {
        throw new TRPCError({ code: "NOT_FOUND", message: "View not found" });
      }

      const updated = await ctx.db.view.update({
        where: { id: input.viewId },
        data: { config: { hiddenColumnIds: input.hiddenColumnIds } },
      });
      return updated;
    }),
});
