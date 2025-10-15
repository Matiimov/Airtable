import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";

export const baseRouter = createTRPCRouter({
  getAll: protectedProcedure.query(async ({ ctx }) => {
    const bases = await ctx.db.base.findMany({
      where: { userId: ctx.session.user.id },
      orderBy: { createdAt: "desc" },
    });
    return bases;
  }),

  create: protectedProcedure
    .input(z.object({ name: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      return await ctx.db.$transaction(async (tx) => {
        await tx.user.upsert({
          where: { id: ctx.session.user.id },
          update: {
            name: ctx.session.user.name ?? undefined,
            email: ctx.session.user.email ?? undefined,
            image: ctx.session.user.image ?? undefined,
          },
          create: {
            id: ctx.session.user.id,
            name: ctx.session.user.name ?? null,
            email: ctx.session.user.email,
            image: ctx.session.user.image ?? null,
          },
        });

        const base = await tx.base.create({
          data: {
            name: input.name,
            userId: ctx.session.user.id,
          },
        });

        const table = await tx.table.create({
          data: {
            name: "Table 1",
            baseId: base.id,
          },
        });

        const defaultColumns = [
          { name: "Name", type: "text" as const },
          { name: "Notes", type: "text" as const },
          { name: "Assignee", type: "text" as const },
          { name: "Status", type: "text" as const },
          { name: "Attachments", type: "text" as const },
        ];

        await tx.column.createMany({
          data: defaultColumns.map((column) => ({
            ...column,
            tableId: table.id,
          })),
        });

        const emptyRows = Array.from({ length: 3 }).map(() => ({
          tableId: table.id,
          data: {},
        }));

        await tx.row.createMany({ data: emptyRows });

        return base;
      });
    }),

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
});
