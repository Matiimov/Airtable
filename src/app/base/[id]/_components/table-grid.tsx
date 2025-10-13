"use client";

import { useMemo } from "react";
import {
  flexRender,
  getCoreRowModel,
  type ColumnDef,
  useReactTable,
} from "@tanstack/react-table";

import { api } from "@/trpc/react";

type TableGridProps = {
  tableId: string;
};

type RowRecord = {
  id: string;
  data: Record<string, unknown>;
};

export function TableGrid({ tableId }: TableGridProps) {
  const utils = api.useUtils();

  const {
    data: columns = [],
    isLoading: columnsLoading,
  } = api.column.getByTableId.useQuery({ tableId });

  const {
    data: rows = [],
    isLoading: rowsLoading,
  } = api.row.getByTableId.useQuery({ tableId });

  const createRow = api.row.createEmptyRow.useMutation({
    onSuccess: () => utils.row.getByTableId.invalidate({ tableId }),
  });

  const createColumn = api.column.create.useMutation({
    onSuccess: () => utils.column.getByTableId.invalidate({ tableId }),
  });

  const handleAddColumn = async () => {
    const fallbackName = `Column ${columns.length + 1}`;
    await createColumn.mutateAsync({
      tableId,
      name: fallbackName,
      type: "text",
    });
  };

  const columnDefs = useMemo<ColumnDef<RowRecord>[]>(
    () => {
      const rowNumberColumn: ColumnDef<RowRecord> = {
        id: "__row_number",
        size: 48,
        header: () => null,
        cell: ({ row }) => (
          <div className="flex h-full items-center justify-center px-2 text-xs font-medium text-slate-400">
            {row.index + 1}
          </div>
        ),
      };

      const generated = columns.map((column) => ({
        id: column.id,
        header: column.name,
        cell: ({ row }: { row: { original: RowRecord } }) => {
          const value = row.original.data[column.id];
          const display =
            typeof value === "number" || typeof value === "string"
              ? value
              : "";
          return (
            <div
              tabIndex={0}
              className="min-h-[44px] w-full px-3 py-2 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {display}
            </div>
          );
        },
      }));

      const addColumn: ColumnDef<RowRecord> = {
        id: "__add_column",
        size: 60,
        header: () => (
          <button
            type="button"
            onClick={handleAddColumn}
            disabled={createColumn.isPending}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-dashed border-slate-300 text-lg font-semibold text-slate-400 transition hover:border-slate-400 hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-60"
            title="Add column"
          >
            +
          </button>
        ),
        cell: () => <div className="h-[44px]" />,
      };

      return [rowNumberColumn, ...generated, addColumn];
    },
    [columns, createColumn.isPending],
  );

  const tableData = useMemo<RowRecord[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        data: (row.data as Record<string, unknown>) ?? {},
      })),
    [rows],
  );

  const table = useReactTable({
    data: tableData,
    columns: columnDefs,
    getCoreRowModel: getCoreRowModel(),
  });

  if (columnsLoading || rowsLoading) {
    return (
      <div className="flex min-h-32 items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <span className="text-sm text-slate-500">Loading grid…</span>
      </div>
    );
  }

  if (columns.length === 0) {
    return (
      <div className="flex min-h-32 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
        No columns yet.
      </div>
    );
  }

  const handleAddRow = async () => {
    await createRow.mutateAsync({ tableId });
  };

  const visibleColumns = table.getVisibleLeafColumns();

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full table-fixed border-collapse text-sm text-slate-700">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th key={header.id} className="px-3 py-2 font-medium">
                    {flexRender(
                      header.column.columnDef.header,
                      header.getContext(),
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="border-t border-slate-100">
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="align-top">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-slate-100">
              {visibleColumns.map((column, index) => (
                <td key={column.id} className="align-top">
                  {index === 0 ? (
                    <button
                      type="button"
                      onClick={handleAddRow}
                      disabled={createRow.isPending}
                      className="flex h-[44px] w-full items-center justify-center text-lg font-semibold text-slate-400 transition hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-60"
                      title="Add row"
                    >
                      +
                    </button>
                  ) : null}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
