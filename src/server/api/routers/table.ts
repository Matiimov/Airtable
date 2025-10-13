import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

export const tableRouter = createTRPCRouter({
  getByBaseId: protectedProcedure
    .input(z.object({ baseId: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.db.table.findMany({
        where: { baseId: input.baseId },
        orderBy: { createdAt: "asc" },
      });
    }),

  create: protectedProcedure
    .input(z.object({ baseId: z.string(), name: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      return await ctx.db.$transaction(async (tx) => {
        const newTable = await tx.table.create({
          data: { name: input.name, baseId: input.baseId },
        });

        const defaultColumns = [
          { name: "Name", type: "text" as const },
          { name: "Notes", type: "text" as const },
          { name: "Assignee", type: "text" as const },
          { name: "Status", type: "text" as const },
          { name: "Attachments", type: "text" as const },
        ];
        await tx.column.createMany({
          data: defaultColumns.map((c) => ({ ...c, tableId: newTable.id })),
        });

        const emptyRows = Array.from({ length: 3 }).map(() => ({
          tableId: newTable.id,
          data: {},
        }));
        await tx.row.createMany({ data: emptyRows });

        return newTable;
      });
    }),
});
