import type { ColumnType, Prisma } from "@prisma/client";

export const DEFAULT_COLUMNS: Array<{ name: string; type: ColumnType }> = [
  { name: "Name", type: "text" },
  { name: "Address", type: "text" },
  { name: "Phone", type: "number" },
  { name: "Comments", type: "text" },
];

export function buildEmptyRows(tableId: string, count = 3) {
  return Array.from({ length: count }).map(() => ({
    tableId,
    data: {} as Prisma.JsonObject,
  }));
}
