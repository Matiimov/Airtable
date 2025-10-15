"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  type ColumnDef,
  useReactTable,
} from "@tanstack/react-table";
import { useVirtualizer, type Virtualizer } from "@tanstack/react-virtual";

import { api } from "@/trpc/react";
import type { Prisma } from "@prisma/client";

export type SavingStatus = "idle" | "saving" | "saved";

type TableGridProps = {
  tableId: string;
  onSavingStateChange?: (status: SavingStatus) => void;
};

type RowRecord = {
  id: string;
  data: Record<string, unknown>;
};

export function TableGrid({ tableId, onSavingStateChange }: TableGridProps) {
  const utils = api.useUtils();
  const pendingCellsRef = useRef<Set<string>>(new Set());
  const [, forcePendingUpdate] = useReducer((value: number) => value + 1, 0);
  const cellRefs = useRef<Map<string, HTMLElement>>(new Map());
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const rowVirtualizerRef = useRef<Virtualizer<HTMLDivElement, Element> | null>(
    null,
  );
  const queryInput = useMemo(
    () => ({ tableId, limit: 1_000 as const }),
    [tableId],
  );
  const updateCell = api.row.updateCell.useMutation();

  const {
    data: columns = [],
    isLoading: columnsLoading,
  } = api.column.getByTableId.useQuery({ tableId });

  const {
    data: rowsPages,
    isLoading: rowsLoading,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = api.row.getByTableIdInfinite.useInfiniteQuery(queryInput, {
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  const rowsData = useMemo(
    () =>
      rowsPages?.pages.flatMap((page) =>
        page.items.map((row) => ({
          id: row.id,
          data: (row.data as Record<string, unknown>) ?? {},
        })),
      ) ?? [],
    [rowsPages?.pages],
  );

  const gridRows = rowsData;
  const [editingCell, setEditingCell] = useState<
    { rowId: string; columnId: string } | null
  >(null);
  const [editingValue, setEditingValue] = useState("");
  const [focusedCell, setFocusedCell] = useState<
    { rowId: string; columnId: string } | null
  >(null);

  const columnIds = useMemo(() => columns.map((column) => column.id), [columns]);

  const setFocusedCellState = useCallback(
    (cell: { rowId: string; columnId: string } | null) => {
      setFocusedCell((current) => {
        if (
          (cell === null && current === null) ||
          (cell &&
            current &&
            cell.rowId === current.rowId &&
            cell.columnId === current.columnId)
        ) {
          return current;
        }
        return cell;
      });
    },
    [],
  );

  const registerCellRef = useCallback((key: string, node: HTMLElement | null) => {
    if (node) {
      cellRefs.current.set(key, node);
    } else {
      cellRefs.current.delete(key);
    }
  }, []);

  const focusCell = useCallback(
    (cell: { rowId: string; columnId: string } | null) => {
      if (!cell) return;
      setFocusedCellState(cell);
      const rowIndex = gridRows.findIndex((row) => row.id === cell.rowId);
      if (rowIndex !== -1) {
        rowVirtualizerRef.current?.scrollToIndex(rowIndex, { align: "auto" });
      }
      const key = `${cell.rowId}:${cell.columnId}`;
      const node = cellRefs.current.get(key);
      if (node) {
        requestAnimationFrame(() => {
          const latestNode = cellRefs.current.get(key);
          latestNode?.focus();
        });
      } else {
        requestAnimationFrame(() => {
          const latestNode = cellRefs.current.get(key);
          if (latestNode) {
            latestNode.focus();
          } else {
            setTimeout(() => {
              const fallbackNode = cellRefs.current.get(key);
              fallbackNode?.focus();
            }, 16);
          }
        });
      }
    },
    [gridRows, setFocusedCellState],
  );

  useEffect(() => {
    setEditingCell(null);
    setEditingValue("");
    setFocusedCellState(null);
  }, [tableId, setFocusedCellState]);

  useEffect(() => {
    setEditingCell(null);
    setEditingValue("");

    if (columnIds.length === 0) {
      setFocusedCellState(null);
      return;
    }

    let nextFocus: { rowId: string; columnId: string } | null = null;
    setFocusedCell((current) => {
      if (rowsData.length === 0) {
        nextFocus = null;
        return null;
      }

      const rowStillExists = current
        ? rowsData.some((row) => row.id === current.rowId)
        : false;
      const columnStillExists = current
        ? columnIds.includes(current.columnId)
        : false;

      if (current && rowStillExists && columnStillExists) {
        nextFocus = current;
        return current;
      }

      const fallback = { rowId: rowsData[0]!.id, columnId: columnIds[0]! };
      nextFocus = fallback;
      return fallback;
    });

    if (nextFocus) {
      requestAnimationFrame(() => {
        const node = cellRefs.current.get(
          `${nextFocus!.rowId}:${nextFocus!.columnId}`,
        );
        node?.focus();
      });
    }
  }, [columnIds, rowsData, setFocusedCellState]);

  const createRow = api.row.createEmptyRow.useMutation({
    onSuccess: async () => {
      await utils.row.getByTableIdInfinite.invalidate(queryInput);
    },
  });

  const createColumn = api.column.create.useMutation({
    onSuccess: () => utils.column.getByTableId.invalidate({ tableId }),
  });

  const markCellPending = useCallback(
    (key: string) => {
      const pending = pendingCellsRef.current;
      const previousSize = pending.size;
      pending.add(key);
      if (pending.size !== previousSize) {
        forcePendingUpdate();
      }
      return pending.size;
    },
    [forcePendingUpdate],
  );

  const clearCellPending = useCallback(
    (key: string) => {
      const pending = pendingCellsRef.current;
      const existed = pending.delete(key);
      if (existed) {
        forcePendingUpdate();
      }
      return pending.size;
    },
    [forcePendingUpdate],
  );

  const getCellCoordinates = useCallback(
    (cell: { rowId: string; columnId: string } | null) => {
      if (!cell) return null;
      const rowIndex = gridRows.findIndex((row) => row.id === cell.rowId);
      const colIndex = columnIds.indexOf(cell.columnId);
      if (rowIndex === -1 || colIndex === -1) {
        return null;
      }
      return { rowIndex, colIndex };
    },
    [columnIds, gridRows],
  );

  const focusCellByPosition = useCallback(
    (rowIndex: number, colIndex: number) => {
      if (
        rowIndex < 0 ||
        rowIndex >= gridRows.length ||
        colIndex < 0 ||
        colIndex >= columnIds.length
      ) {
        return;
      }
      const target = {
        rowId: gridRows[rowIndex]!.id,
        columnId: columnIds[colIndex]!,
      };
      focusCell(target);
    },
    [columnIds, focusCell, gridRows],
  );

  const moveFocus = useCallback(
    (direction: "left" | "right" | "up" | "down") => {
      const coordinates = getCellCoordinates(focusedCell);
      if (!coordinates) return;

      const { rowIndex, colIndex } = coordinates;
      if (direction === "left") {
        focusCellByPosition(rowIndex, colIndex - 1);
      } else if (direction === "right") {
        focusCellByPosition(rowIndex, colIndex + 1);
      } else if (direction === "up") {
        focusCellByPosition(rowIndex - 1, colIndex);
      } else if (direction === "down") {
        focusCellByPosition(rowIndex + 1, colIndex);
      }
    },
    [focusCellByPosition, focusedCell, getCellCoordinates],
  );

  const handleAddColumn = useCallback(async () => {
    const fallbackName = `Column ${columns.length + 1}`;
    await createColumn.mutateAsync({
      tableId,
      name: fallbackName,
      type: "text",
    });
  }, [columns.length, createColumn, tableId]);

  const startEditing = useCallback(
    (rowId: string, columnId: string) => {
      const row = gridRows.find((item) => item.id === rowId);
      const rawValue = row?.data[columnId];
      const initialValue =
        typeof rawValue === "number" || typeof rawValue === "string"
          ? String(rawValue)
          : "";
      setFocusedCellState({ rowId, columnId });
      setEditingCell({ rowId, columnId });
      setEditingValue(initialValue);
    },
    [gridRows, setFocusedCellState],
  );

  const cancelEditing = useCallback(() => {
    if (editingCell) {
      focusCell(editingCell);
    }
    setEditingCell(null);
    setEditingValue("");
  }, [editingCell, focusCell]);

  const commitEditing = useCallback(
    (nextCell?: { rowId: string; columnId: string } | null) => {
      if (!editingCell) return;

      const { rowId, columnId } = editingCell;
      const currentCell = { rowId, columnId };
      const currentRows = gridRows;
      const currentRow = currentRows.find((row) => row.id === rowId);
      if (!currentRow) {
        setEditingCell(null);
        setEditingValue("");
        return;
      }

      const previousRawValue = currentRow.data[columnId];
      const previousValue =
        typeof previousRawValue === "number" || typeof previousRawValue === "string"
          ? String(previousRawValue)
          : "";
      const hasChanged = previousValue !== editingValue;

      const updatedRows = hasChanged
        ? currentRows.map((row) => {
            if (row.id !== rowId) return row;
            const nextData = { ...row.data };
            if (editingValue.length === 0) {
              delete nextData[columnId];
            } else {
              nextData[columnId] = editingValue;
            }
            return {
              ...row,
              data: nextData,
            };
        })
        : currentRows;

      const nextRowsReference = hasChanged ? updatedRows : currentRows;
      if (nextCell) {
        const nextRow = nextRowsReference.find((row) => row.id === nextCell.rowId);
        const nextRawValue = nextRow?.data[nextCell.columnId];
        const nextValue =
          typeof nextRawValue === "number" || typeof nextRawValue === "string"
            ? String(nextRawValue)
            : "";
        setFocusedCellState(nextCell);
        setEditingCell(nextCell);
        setEditingValue(nextValue);
      } else {
        setEditingCell(null);
        setEditingValue("");
        focusCell(currentCell);
      }

      if (!hasChanged) {
        return;
      }

      const valueToPersist = editingValue.length === 0 ? null : editingValue;

      const previousInfinite =
        utils.row.getByTableIdInfinite.getInfiniteData(queryInput);
      utils.row.getByTableIdInfinite.setInfiniteData(queryInput, (data) => {
        if (!data) return data;
        return {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((item) => {
              if (item.id !== rowId) return item;
              const currentJson =
                (item.data as Prisma.JsonObject | null) ?? {};
              const nextJson: Prisma.JsonObject = { ...currentJson };
              if (valueToPersist === null) {
                delete nextJson[columnId];
              } else {
                nextJson[columnId] = valueToPersist;
              }
              return {
                ...item,
                data: nextJson,
              };
            }),
          })),
        };
      });

      const pendingKey = `${rowId}:${columnId}`;
      markCellPending(pendingKey);
      onSavingStateChange?.("saving");

      updateCell.mutate(
        { rowId, columnId, value: valueToPersist },
        {
          onSuccess: (updatedRow) => {
            const remaining = clearCellPending(pendingKey);
            utils.row.getByTableIdInfinite.setInfiniteData(
              queryInput,
              (data) => {
                if (!data) return data;
                return {
                  ...data,
                  pages: data.pages.map((page) => ({
                    ...page,
                    items: page.items.map((item) => {
                      if (item.id !== updatedRow.id) return item;
                      const normalizedData =
                        (updatedRow.data as Prisma.JsonObject | null) ?? {};
                      return {
                        ...item,
                        data: normalizedData,
                      };
                    }),
                  })),
                };
              },
            );
            if (remaining === 0) {
              onSavingStateChange?.("saved");
            }
          },
          onError: () => {
            const remaining = clearCellPending(pendingKey);
            utils.row.getByTableIdInfinite.setInfiniteData(
              queryInput,
              () => previousInfinite,
            );
            if (remaining === 0) {
              onSavingStateChange?.("idle");
            } else {
              onSavingStateChange?.("saving");
            }
          },
          onSettled: () => {
            void utils.row.getByTableIdInfinite.invalidate(queryInput);
          },
        },
      );
    },
    [
      clearCellPending,
      editingCell,
      editingValue,
      focusCell,
      gridRows,
      markCellPending,
      onSavingStateChange,
      setFocusedCellState,
      queryInput,
      updateCell,
      utils,
    ],
  );

  const getAdjacentCell = useCallback(
    (direction: "next" | "prev") => {
      if (!editingCell) return null;
      const rowIds = gridRows.map((row) => row.id);
      const colIds = columnIds;
      const rowIndex = rowIds.indexOf(editingCell.rowId);
      const colIndex = colIds.indexOf(editingCell.columnId);
      if (rowIndex === -1 || colIndex === -1) return null;

      if (direction === "next") {
        if (colIndex < colIds.length - 1) {
          const nextColumnId = colIds[colIndex + 1];
          if (!nextColumnId) return null;
          return { rowId: editingCell.rowId, columnId: nextColumnId };
        }
        if (rowIndex < rowIds.length - 1) {
          const nextRowId = rowIds[rowIndex + 1];
          const firstColumnId = colIds[0];
          if (!nextRowId || !firstColumnId) return null;
          return { rowId: nextRowId, columnId: firstColumnId };
        }
        return null;
      }

      if (colIndex > 0) {
        const previousColumnId = colIds[colIndex - 1];
        if (!previousColumnId) return null;
        return { rowId: editingCell.rowId, columnId: previousColumnId };
      }
      if (rowIndex > 0) {
        const previousRowId = rowIds[rowIndex - 1];
        const lastColumnId = colIds[colIds.length - 1];
        if (!previousRowId || !lastColumnId) return null;
        return {
          rowId: previousRowId,
          columnId: lastColumnId,
        };
      }
      return null;
    },
    [columnIds, editingCell, gridRows],
  );

  const columnDefs = useMemo<ColumnDef<RowRecord>[]>(
    () => {
      const rowNumberColumn: ColumnDef<RowRecord> = {
        id: "__row_number",
        size: 48,
        header: () => (
          <div className="flex h-full items-center justify-center">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-blue-500 focus:ring-blue-200"
            />
          </div>
        ),
        cell: ({ row }) => (
          <div className="flex h-full items-center justify-center px-2 text-xs font-medium text-slate-400">
            {row.index + 1}
          </div>
        ),
      };

      const generated = columns.map((column) => ({
        id: column.id,
        header: () => (
          <div className="flex h-full items-center gap-2 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>{column.name}</span>
          </div>
        ),
        cell: ({ row }: { row: { original: RowRecord } }) => {
          const isEditable = columnIds.includes(column.id);
          const isEditing =
            editingCell?.rowId === row.original.id &&
            editingCell.columnId === column.id;
          const cellKey = `${row.original.id}:${column.id}`;
          const rawValue = row.original.data[column.id];
          const displayValue =
            typeof rawValue === "number" || typeof rawValue === "string"
              ? String(rawValue)
              : "";
          const pendingKey = `${row.original.id}:${column.id}`;
          const isPending = pendingCellsRef.current.has(pendingKey);
          const isFocused =
            focusedCell?.rowId === row.original.id &&
            focusedCell.columnId === column.id;

          if (isEditing) {
            return (
              <input
                autoFocus
                ref={(node) => registerCellRef(cellKey, node)}
                value={editingValue}
                onChange={(event) => setEditingValue(event.target.value)}
                onBlur={() => commitEditing(null)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commitEditing(null);
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    cancelEditing();
                  } else if (event.key === "Tab") {
                    event.preventDefault();
                    const nextCell = getAdjacentCell(
                      event.shiftKey ? "prev" : "next",
                    );
                    commitEditing(nextCell);
                  }
                }}
                className="w-full px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            );
          }

          return (
            <div
              ref={(node) => registerCellRef(cellKey, node)}
              role="button"
              tabIndex={isFocused ? 0 : -1}
              onMouseDown={(event) => {
                event.preventDefault();
                focusCell({ rowId: row.original.id, columnId: column.id });
              }}
              onClick={() => {
                focusCell({ rowId: row.original.id, columnId: column.id });
              }}
              onDoubleClick={() => {
                if (isEditable) {
                  startEditing(row.original.id, column.id);
                }
              }}
              onFocus={() =>
                setFocusedCellState({
                  rowId: row.original.id,
                  columnId: column.id,
                })
              }
              onKeyDown={(event) => {
                if ((event.key === "Enter" || event.key === "F2") && isEditable) {
                  event.preventDefault();
                  startEditing(row.original.id, column.id);
                } else if (event.key === "ArrowRight") {
                  event.preventDefault();
                  moveFocus("right");
                } else if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  moveFocus("left");
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  moveFocus("up");
                } else if (event.key === "ArrowDown") {
                  event.preventDefault();
                  moveFocus("down");
                } else if (event.key === "Tab") {
                  event.preventDefault();
                  moveFocus(event.shiftKey ? "left" : "right");
                }
              }}
              className={`relative min-h-[44px] w-full border border-transparent px-3 pr-7 py-2 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isFocused ? "border-blue-500 ring-2 ring-blue-400 ring-offset-1" : ""
              } ${isPending ? "opacity-70" : ""}`}
            >
              {displayValue}
              {isPending ? (
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400">
                  <svg
                    viewBox="0 0 16 16"
                    className="h-3.5 w-3.5 animate-spin"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <circle cx="8" cy="8" r="6" className="opacity-20" />
                    <path d="M14 8a6 6 0 0 0-6-6" strokeLinecap="round" />
                  </svg>
                </span>
              ) : null}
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
    [
      cancelEditing,
      columnIds,
      columns,
      commitEditing,
      createColumn.isPending,
      editingCell?.columnId,
      editingCell?.rowId,
      editingValue,
      focusCell,
      focusedCell?.columnId,
      focusedCell?.rowId,
      getAdjacentCell,
      handleAddColumn,
      moveFocus,
      registerCellRef,
      setFocusedCellState,
      startEditing,
    ],
  );

  const table = useReactTable({
    data: gridRows,
    columns: columnDefs,
    getCoreRowModel: getCoreRowModel(),
  });

  const tableRows = table.getRowModel().rows;

  const rowVirtualizer = useVirtualizer<HTMLDivElement, Element>({
    count: tableRows.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 48,
    overscan: 10,
  });

  rowVirtualizerRef.current = rowVirtualizer;

  const virtualItems = rowVirtualizer.getVirtualItems();
  const paddingTop = virtualItems.length > 0 ? virtualItems[0]!.start : 0;
  const paddingBottom = Math.max(
    0,
    rowVirtualizer.getTotalSize() -
      (virtualItems.length > 0 ? virtualItems[virtualItems.length - 1]!.end : 0),
  );

  useEffect(() => {
    if (!hasNextPage || isFetchingNextPage) return;
    if (tableRows.length === 0) return;
    const lastItem = virtualItems[virtualItems.length - 1];
    if (!lastItem) return;
    const fetchThreshold = Math.max(0, Math.floor(tableRows.length * 0.65));
    if (lastItem.index >= fetchThreshold) {
      void fetchNextPage();
    }
  }, [
    virtualItems,
    tableRows.length,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  ]);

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
    <div className="-mx-6 overflow-x-auto px-6">
      <div
        ref={scrollContainerRef}
        className="max-h-[calc(100vh-260px)] overflow-y-auto"
      >
        <table className="w-full border border-slate-200 bg-white text-sm text-slate-800">
          <thead className="sticky top-0 z-10 bg-white">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-slate-200">
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className="min-w-[80px] border-r border-slate-200 bg-white py-2 last:border-r-0"
                  >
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
            {paddingTop > 0 ? (
              <tr>
                <td
                  colSpan={visibleColumns.length}
                  style={{ height: paddingTop }}
                  className="border-none p-0"
                />
              </tr>
            ) : null}

            {virtualItems.map((virtualRow) => {
              const row = tableRows[virtualRow.index];
              if (!row) return null;
              return (
                <tr key={row.id} data-index={virtualRow.index}>
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className="border-t border-r border-slate-200 px-1 last:border-r-0"
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              );
            })}

            {paddingBottom > 0 ? (
              <tr>
                <td
                  colSpan={visibleColumns.length}
                  style={{ height: paddingBottom }}
                  className="border-none p-0"
                />
              </tr>
            ) : null}

            <tr>
              {visibleColumns.map((column, index) => (
                <td
                  key={column.id}
                  className={`border-t border-r border-slate-200 px-1 last:border-r-0 ${
                    index === 0 ? "bg-white" : ""
                  }`}
                >
                  {index === 0 ? (
                    <button
                      type="button"
                      onClick={handleAddRow}
                      disabled={createRow.isPending}
                      className="flex h-[40px] w-full items-center justify-center text-lg font-semibold text-slate-400 transition hover:text-slate-600 disabled:cursor-not-allowed disabled:opacity-60"
                      title="Add row"
                    >
                      +
                    </button>
                  ) : null}
                </td>
              ))}
            </tr>

            <tr>
              <td
                colSpan={visibleColumns.length}
                className="border-t border-slate-200 bg-white py-3 text-center text-xs text-slate-400"
              >
                {isFetchingNextPage
                  ? "Loading more rows…"
                  : hasNextPage
                    ? "Scroll to load more rows"
                    : "No more rows"}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
