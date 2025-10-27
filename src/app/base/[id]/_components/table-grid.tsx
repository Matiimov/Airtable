"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  flexRender,
  getCoreRowModel,
  type ColumnDef,
  type VisibilityState,
  type ColumnSizingState,
  useReactTable,
} from "@tanstack/react-table";
import { useVirtualizer, type Virtualizer } from "@tanstack/react-virtual";

import { api } from "@/trpc/react";
import type { Prisma } from "@prisma/client";
import type { RouterOutputs } from "@/trpc/react";

export type SavingStatus = "idle" | "saving" | "saved";

type MatchSummary = {
  totalCells: number;
  recordCount: number;
};

type TableGridProps = {
  tableId: string;
  onSavingStateChange?: (status: SavingStatus) => void;
  searchTerm: string;
  activeMatchIndex: number;
  onMatchSummaryChange?: (summary: MatchSummary) => void;
  onActiveMatchIndexChange?: (index: number) => void;
  sortBy?: Array<{ columnId: string; direction: "asc" | "desc" }>;
  hiddenColumnIds?: string[];
  highlightedColumnIds?: string[];
  filters?: Array<{
    columnId: string;
    op:
      | "eq"
      | "neq"
      | "contains"
      | "not_contains"
      | "gt"
      | "gte"
      | "lt"
      | "lte"
      | "is_empty"
      | "is_not_empty";
    value?: string | number | boolean;
    join?: "and" | "or";
  }>;
};

type RowRecord = {
  id: string;
  data: Record<string, unknown>;
};

type RowsPage = RouterOutputs["row"]["getByTableIdInfinite"];
type RowItem = RowsPage["items"][number];
type ColumnItem = RouterOutputs["column"]["getByTableId"][number];

function ColumnTypeIcon({ type }: { type: "text" | "number" }) {
  const href =
    type === "number"
      ? "/icons/icon_definitions.svg#HashStraight"
      : "/icons/icon_definitions.svg#TextAlt";
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      className="icon flex-none"
      style={{ shapeRendering: "geometricPrecision" }}
    >
      <use fill="currentColor" href={href} />
    </svg>
  );
}

export function TableGrid({
  tableId,
  onSavingStateChange,
  searchTerm,
  activeMatchIndex,
  onMatchSummaryChange,
  onActiveMatchIndexChange,
  sortBy,
  hiddenColumnIds = [],
  highlightedColumnIds,
  filters,
}: TableGridProps) {
  const utils = api.useUtils();
  const persistVersionRef = useRef<Map<string, number>>(new Map());
  const lastPersistedRef = useRef<Map<string, string | null>>(new Map());
  const persistTimersRef = useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map());
  const inFlightCountRef = useRef(0);
  const optimisticRowCounterRef = useRef(0);
  const optimisticColCounterRef = useRef(0);
  const cellRefs = useRef<Map<string, HTMLElement>>(new Map());
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const rowVirtualizerRef = useRef<Virtualizer<HTMLDivElement, Element> | null>(
    null,
  );
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const ioRef = useRef<IntersectionObserver | null>(null);
  const savingVisualTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const suppressRefocusOnBlurRef = useRef(false);
  const trimmedSearch = searchTerm.trim();
  const isSearching = trimmedSearch.length > 0;
  const queryInput = useMemo(
    () => ({
      tableId,
      limit: 500 as const, // Smaller pages for faster response times
      ...(sortBy && sortBy.length > 0 ? { sortBy } : {}),
      ...(filters && filters.length > 0 ? { filters } : {}),
    }),
    [tableId, sortBy, filters],
  );
  const searchQueryInput = useMemo(
    () =>
      isSearching
        ? {
            tableId,
            query: trimmedSearch,
            limit: 500 as const, // Smaller pages for faster response times
            ...(sortBy && sortBy.length > 0 ? { sortBy } : {}),
            ...(filters && filters.length > 0 ? { filters } : {}),
          }
        : null,
    [isSearching, tableId, trimmedSearch, sortBy, filters],
  );
  const updateCell = api.row.updateCell.useMutation({
    retry: 1, // Retry once on failure for transient network errors
  });

  const { data: columns = [], isLoading: columnsLoading } =
    api.column.getByTableId.useQuery({ tableId });

  const defaultQuery = api.row.getByTableIdInfinite.useInfiniteQuery(
    queryInput,
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
      enabled: !isSearching,
      // Performance optimizations: prevent unnecessary refetches
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      // Set generous staleTime to prevent automatic refetches
      staleTime: 30_000, // 30 seconds
      // Cache hygiene: garbage collect after 5 minutes to prevent memory bloat
      gcTime: 5 * 60 * 1000, // 5 minutes
    },
  );

  const searchQuery = api.row.searchRows.useInfiniteQuery(
    searchQueryInput ?? {
      tableId,
      query: trimmedSearch,
      limit: 500 as const, // Larger page size to reduce request count
    },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
      enabled: isSearching && Boolean(searchQueryInput),
      // Performance optimizations: prevent unnecessary refetches
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      // Set generous staleTime to prevent automatic refetches
      staleTime: 30_000, // 30 seconds
      // Cache hygiene: garbage collect after 5 minutes to prevent memory bloat
      gcTime: 5 * 60 * 1000, // 5 minutes
    },
  );

  // Use the active query based on whether we're searching
  const activeQuery = isSearching ? searchQuery : defaultQuery;

  const rowsLoading = activeQuery.isLoading;
  const hasNextPage = activeQuery.hasNextPage;
  const fetchNextPage = activeQuery.fetchNextPage;
  const isFetchingNextPage = activeQuery.isFetchingNextPage;

  // Refs to avoid re-creating scroll handlers and loops
  const hasNextPageRef = useRef(hasNextPage);
  const isFetchingNextPageRef = useRef(isFetchingNextPage);
  const fetchInProgressRef = useRef(false);
  const fetchNextPageRef = useRef(fetchNextPage);
  const didInitialTopOffRef = useRef(false);
  useEffect(() => {
    hasNextPageRef.current = hasNextPage;
  }, [hasNextPage]);
  useEffect(() => {
    isFetchingNextPageRef.current = isFetchingNextPage;
  }, [isFetchingNextPage]);
  useEffect(() => {
    fetchNextPageRef.current = fetchNextPage;
  }, [fetchNextPage]);
  // Reset initial prefetch flag when table or search mode changes
  useEffect(() => {
    didInitialTopOffRef.current = false;
  }, [tableId, isSearching]);

  const maybeFetchMore = useCallback(async () => {
    if (!hasNextPageRef.current) return;
    if (isFetchingNextPageRef.current) return;
    if (fetchInProgressRef.current) return;
    fetchInProgressRef.current = true;
    try {
      await fetchNextPageRef.current?.();
    } finally {
      fetchInProgressRef.current = false;
    }
  }, []);

  // Reset the one-time top-off when table or search mode changes
  useEffect(() => {
    didInitialTopOffRef.current = false;
  }, [tableId, isSearching]);

  const rowsData = useMemo(
    () =>
      (activeQuery.data?.pages ?? []).flatMap((page) =>
        page.items.map((row) => ({
          id: row.id,
          data: (row.data as Record<string, unknown>) ?? {},
        })),
      ),
    [activeQuery.data?.pages],
  );

  const gridRows = rowsData;
  const visibleDataColumnIds = useMemo(
    () =>
      columns.filter((c) => !hiddenColumnIds.includes(c.id)).map((c) => c.id),
    [columns, hiddenColumnIds],
  );
  const highlightedSet = useMemo(
    () => new Set(highlightedColumnIds ?? []),
    [highlightedColumnIds],
  );
  const columnVisibility = useMemo<VisibilityState>(() => {
    const map: VisibilityState = {};
    columns.forEach((c) => {
      map[c.id] = !hiddenColumnIds.includes(c.id);
    });
    return map;
  }, [columns, hiddenColumnIds]);
  const columnIds = useMemo(() => visibleDataColumnIds, [visibleDataColumnIds]);
  const normalizedSearchTerm = trimmedSearch.toLowerCase();

  const matchCells = useMemo(() => {
    if (!isSearching || !searchQuery.data) {
      return [] as Array<{ rowId: string; columnId: string }>;
    }
    const matches: Array<{ rowId: string; columnId: string }> = [];
    const columnOrder = columnIds;
    searchQuery.data.pages.forEach((page) => {
      page.items.forEach((row) => {
        const rowData = (row.data as Record<string, unknown>) ?? {};
        columnOrder.forEach((columnId) => {
          const value = rowData[columnId];
          if (
            typeof value === "string" ||
            typeof value === "number" ||
            typeof value === "boolean"
          ) {
            const textValue = String(value).toLowerCase();
            if (textValue.includes(normalizedSearchTerm)) {
              matches.push({ rowId: row.id, columnId });
            }
          }
        });
      });
    });
    return matches;
  }, [columnIds, isSearching, normalizedSearchTerm, searchQuery.data]);

  const matchLookup = useMemo(() => {
    const byRow = new Map<string, Set<string>>();
    matchCells.forEach(({ rowId, columnId }) => {
      if (!byRow.has(rowId)) {
        byRow.set(rowId, new Set());
      }
      byRow.get(rowId)!.add(columnId);
    });
    return byRow;
  }, [matchCells]);
  const [editingCell, setEditingCell] = useState<{
    rowId: string;
    columnId: string;
  } | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [focusedCell, setFocusedCell] = useState<{
    rowId: string;
    columnId: string;
  } | null>(null);
  const addColumnInputRef = useRef<HTMLInputElement | null>(null);
  const editColumnInputRef = useRef<HTMLInputElement | null>(null);
  const [addColumnPopover, setAddColumnPopover] = useState<{
    anchor: { top: number; left: number; width: number };
  } | null>(null);
  const [newColumnType, setNewColumnType] = useState<"text" | "number">("text");
  const [newColumnName, setNewColumnName] = useState("");
  const [selectedColumnId, setSelectedColumnId] = useState<string | null>(null);
  type ColumnEditorState = {
    id: string;
    name: string;
    type: "text" | "number";
    anchor: { top: number; left: number; width: number };
  };

  const [columnEditor, setColumnEditor] = useState<ColumnEditorState | null>(
    null,
  );
  const [editColumnName, setEditColumnName] = useState("");
  const [editColumnType, setEditColumnType] = useState<"text" | "number">(
    "text",
  );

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

  const registerCellRef = useCallback(
    (key: string, node: HTMLElement | null) => {
      if (node) {
        cellRefs.current.set(key, node);
      } else {
        cellRefs.current.delete(key);
      }
    },
    [],
  );

  const focusCell = useCallback(
    (
      cell: { rowId: string; columnId: string } | null,
      options?: { focusDom?: boolean; updateState?: boolean },
    ) => {
      if (!cell) return;
      const shouldFocusDom = options?.focusDom ?? true;
      const shouldUpdateState = options?.updateState ?? true;
      if (shouldUpdateState) {
        setFocusedCellState(cell);
      }
      const rowIndex = gridRows.findIndex((row) => row.id === cell.rowId);
      if (rowIndex !== -1) {
        rowVirtualizerRef.current?.scrollToIndex(rowIndex, { align: "auto" });
      }
      if (!shouldFocusDom) {
        return;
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
    if (!onMatchSummaryChange) return;
    if (!isSearching) {
      onMatchSummaryChange({ totalCells: 0, recordCount: 0 });
      return;
    }
    const total = matchCells.length;
    const recordCount = matchLookup.size;
    onMatchSummaryChange({ totalCells: total, recordCount });
    if (total === 0) {
      onActiveMatchIndexChange?.(-1);
      return;
    }
    if (onActiveMatchIndexChange) {
      if (activeMatchIndex < 0 || activeMatchIndex >= total) {
        onActiveMatchIndexChange(0);
      }
    }
  }, [
    activeMatchIndex,
    isSearching,
    matchCells.length,
    matchLookup.size,
    onActiveMatchIndexChange,
    onMatchSummaryChange,
  ]);

  useEffect(() => {
    if (!isSearching) return;
    if (matchCells.length === 0) return;
    rowVirtualizerRef.current?.scrollToIndex(0);
  }, [isSearching, matchCells.length, trimmedSearch]);

  useEffect(() => {
    if (!isSearching) return;
    if (matchCells.length === 0) return;
    if (activeMatchIndex < 0 || activeMatchIndex >= matchCells.length) return;
    const target = matchCells[activeMatchIndex];
    if (!target) return;

    let cancelled = false;
    const ensureVisible = async () => {
      let attempts = 0;
      let rowIndex = gridRows.findIndex((row) => row.id === target.rowId);
      while (!cancelled && rowIndex === -1 && hasNextPage && attempts < 50) {
        await fetchNextPage();
        rowIndex = gridRows.findIndex((row) => row.id === target.rowId);
        attempts += 1;
      }
      if (cancelled) return;
      if (rowIndex !== -1) {
        focusCell(
          { rowId: target.rowId, columnId: target.columnId },
          { focusDom: false, updateState: false },
        );
        rowVirtualizerRef.current?.scrollToIndex(rowIndex, { align: "center" });
      }
    };

    void ensureVisible();
    return () => {
      cancelled = true;
    };
  }, [
    activeMatchIndex,
    fetchNextPage,
    focusCell,
    gridRows,
    hasNextPage,
    isSearching,
    matchCells,
  ]);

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
      setValidationError(null);
    },
    [gridRows, setFocusedCellState],
  );

  const cancelEditing = useCallback(() => {
    if (editingCell) {
      // Cancel any scheduled persistence for the active cell
      const key = `${editingCell.rowId}:${editingCell.columnId}`;
      const t = persistTimersRef.current.get(key);
      if (t) {
        clearTimeout(t);
        persistTimersRef.current.delete(key);
      }
      focusCell(editingCell);
    }
    setEditingCell(null);
    setEditingValue("");
    setValidationError(null);
  }, [editingCell, focusCell]);
  const createRow = api.row.createEmptyRow.useMutation({
    onMutate: async (variables) => {
      const optimisticId = `optimistic-row-${Date.now()}-${
        (optimisticRowCounterRef.current = optimisticRowCounterRef.current + 1)
      }`;
      const previous =
        utils.row.getByTableIdInfinite.getInfiniteData(queryInput);
      utils.row.getByTableIdInfinite.setInfiniteData(queryInput, (oldData) => {
        if (!oldData) return oldData;
        const newRowData: RowItem = {
          id: optimisticId,
          tableId: variables.tableId,
          data: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        const isDescendingSort =
          sortBy && sortBy.length > 0 && sortBy[0]?.direction === "desc";
        const pages = oldData.pages.map((p, idx) => {
          if (isDescendingSort && idx === 0) {
            return { ...p, items: [newRowData, ...p.items] };
          }
          if (!isDescendingSort && idx === oldData.pages.length - 1) {
            return { ...p, items: [...p.items, newRowData] };
          }
          return p;
        });
        return { ...oldData, pages };
      });
      return { optimisticId, previous };
    },
    onError: (_err, _vars, ctx) => {
      // Remove only the optimistic row we inserted to avoid clobbering
      // other concurrent optimistic rows
      if (ctx?.optimisticId) {
        utils.row.getByTableIdInfinite.setInfiniteData(queryInput, (old) => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map((p) => ({
              ...p,
              items: p.items.filter((it) => it.id !== ctx.optimisticId),
            })),
          };
        });
      }
    },
    onSuccess: async (newRow, _vars, ctx) => {
      utils.row.getByTableIdInfinite.setInfiniteData(queryInput, (oldData) => {
        if (!oldData) return oldData;
        const pages = oldData.pages.map((p) => ({
          ...p,
          items: p.items.map((it) =>
            it.id === ctx?.optimisticId
              ? ({
                  id: newRow.id,
                  tableId: newRow.tableId,
                  data: newRow.data,
                  createdAt: newRow.createdAt,
                  updatedAt: newRow.updatedAt,
                } satisfies RowItem)
              : it,
          ),
        }));
        return { ...oldData, pages };
      });
      await utils.row.getByTableIdInfinite.invalidate(queryInput);
      await utils.table.getRowCount.invalidate({ tableId });
    },
  });

  const createColumn = api.column.create.useMutation({
    onMutate: async (variables) => {
      const optimisticId = `optimistic-col-${Date.now()}-${
        (optimisticColCounterRef.current =
          optimisticColCounterRef.current + 1)
      }`;
      const previous = utils.column.getByTableId.getData({ tableId });
      utils.column.getByTableId.setData({ tableId }, (old) => {
        const list: ColumnItem[] = old ? [...old] : [];
        const optimistic: ColumnItem = {
          id: optimisticId,
          name: variables.name ?? `Column ${list.length + 1}`,
          type: variables.type ?? "text",
          tableId,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        return [...list, optimistic];
      });
      return { optimisticId, previous };
    },
    onError: (_err, _vars, ctx) => {
      // Remove only the optimistic column we inserted to avoid clobbering
      // other concurrent optimistic columns
      if (ctx?.optimisticId) {
        utils.column.getByTableId.setData({ tableId }, (old) => {
          if (!old) return old;
          return old.filter((c) => c.id !== ctx.optimisticId);
        });
      }
    },
    onSuccess: async (newCol, _vars, ctx) => {
      utils.column.getByTableId.setData({ tableId }, (old) => {
        if (!old) return old;
        return old.map((c) => (c.id === ctx?.optimisticId ? newCol : c));
      });
      await utils.column.getByTableId.invalidate({ tableId });
    },
  });
  const updateColumn = api.column.update.useMutation({
    onSuccess: async () => {
      await utils.column.getByTableId.invalidate({ tableId });
    },
  });

  const closeAddColumnModal = useCallback(() => {
    setAddColumnPopover(null);
    setNewColumnName("");
    setNewColumnType("text");
    setSelectedColumnId(null);
  }, []);

  const openAddColumnModal = useCallback((anchorNode: HTMLElement) => {
    const rect = anchorNode.getBoundingClientRect();
    setNewColumnName("");
    setNewColumnType("text");
    setAddColumnPopover({
      anchor: {
        top: rect.bottom + window.scrollY + 6,
        left: rect.left + window.scrollX,
        width: rect.width,
      },
    });
  }, []);

  useEffect(() => {
    if (!addColumnPopover) return;
    const focusTimer = window.setTimeout(() => {
      addColumnInputRef.current?.focus();
    }, 40);
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeAddColumnModal();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKey);
    };
  }, [addColumnPopover, closeAddColumnModal]);

  useEffect(() => {
    return () => {
      if (savingVisualTimerRef.current) {
        clearTimeout(savingVisualTimerRef.current);
        savingVisualTimerRef.current = null;
      }
      // Clear any pending onChange persistence timers
      persistTimersRef.current.forEach((t) => clearTimeout(t));
      persistTimersRef.current.clear();
    };
  }, []);

  const handleCreateColumn = useCallback(() => {
    const trimmedName = newColumnName.trim();
    const fallbackName = `Column ${columns.length + 1}`;
    createColumn.mutate(
      {
        tableId,
        name: trimmedName.length > 0 ? trimmedName : fallbackName,
        type: newColumnType,
      },
      {
        onError: (error) => {
          console.error(error);
        },
      },
    );
    // Close immediately for an instant feel; list is already updated optimistically
    closeAddColumnModal();
  }, [
    closeAddColumnModal,
    columns.length,
    createColumn,
    newColumnName,
    newColumnType,
    tableId,
  ]);

  const closeColumnEditor = useCallback(() => {
    setColumnEditor(null);
    setEditColumnName("");
    setEditColumnType("text");
    setSelectedColumnId(null);
  }, []);

  const openColumnEditor = useCallback(
    (
      column: { id: string; name: string; type: "text" | "number" },
      anchorNode: HTMLElement,
    ) => {
      const rect = anchorNode.getBoundingClientRect();
      setColumnEditor({
        id: column.id,
        name: column.name,
        type: column.type,
        anchor: {
          top: rect.bottom + window.scrollY + 6,
          left: rect.left + window.scrollX,
          width: rect.width,
        },
      });
      setSelectedColumnId(column.id);
      setEditColumnName(column.name);
      setEditColumnType(column.type);
    },
    [],
  );

  const handleSaveColumnEditor = useCallback(async () => {
    if (!columnEditor) return;
    const trimmedName = editColumnName.trim();
    const payload: {
      columnId: string;
      name?: string;
      type?: "text" | "number";
    } = {
      columnId: columnEditor.id,
    };
    if (trimmedName.length > 0 && trimmedName !== columnEditor.name) {
      payload.name = trimmedName;
    }
    if (editColumnType !== columnEditor.type) {
      payload.type = editColumnType;
    }
    if (!payload.name && !payload.type) {
      closeColumnEditor();
      return;
    }
    try {
      await updateColumn.mutateAsync(payload);
    } catch (error) {
      console.error(error);
    } finally {
      closeColumnEditor();
    }
  }, [
    closeColumnEditor,
    columnEditor,
    editColumnName,
    editColumnType,
    updateColumn,
  ]);

  useEffect(() => {
    if (!columnEditor) return;
    const timer = window.setTimeout(() => {
      editColumnInputRef.current?.focus();
      editColumnInputRef.current?.select();
    }, 40);
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeColumnEditor();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", handleKey);
    };
  }, [columnEditor, closeColumnEditor]);

  const handleColumnSelect = useCallback(
    (columnId: string) => {
      setSelectedColumnId(columnId);
      const firstRow = gridRows[0];
      if (firstRow) {
        focusCell({ rowId: firstRow.id, columnId });
      }
    },
    [focusCell, gridRows],
  );

  useEffect(() => {
    if (selectedColumnId && !visibleDataColumnIds.includes(selectedColumnId)) {
      setSelectedColumnId(null);
    }
  }, [selectedColumnId, visibleDataColumnIds]);

  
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
    (direction: "left" | "right" | "up" | "down", wrap = false) => {
      const coordinates = getCellCoordinates(focusedCell);
      if (!coordinates) return;

      const { rowIndex, colIndex } = coordinates;
      if (direction === "left") {
        if (colIndex > 0) {
          focusCellByPosition(rowIndex, colIndex - 1);
        } else if (wrap && rowIndex > 0) {
          focusCellByPosition(rowIndex - 1, columnIds.length - 1);
        }
      } else if (direction === "right") {
        if (colIndex < columnIds.length - 1) {
          focusCellByPosition(rowIndex, colIndex + 1);
        } else if (wrap && rowIndex < gridRows.length - 1) {
          focusCellByPosition(rowIndex + 1, 0);
        }
      } else if (direction === "up") {
        focusCellByPosition(rowIndex - 1, colIndex);
      } else if (direction === "down") {
        focusCellByPosition(rowIndex + 1, colIndex);
      }
      setSelectedColumnId(null);
    },
    [columnIds, gridRows, focusCellByPosition, focusedCell, getCellCoordinates],
  );

  const persistCellValue = useCallback(
    (rowId: string, columnId: string, value: string) => {
      const valueToPersist = value.length === 0 ? null : value;

      const previousInfinite =
        utils.row.getByTableIdInfinite.getInfiniteData(queryInput);
      const previousSearchInfinite = searchQueryInput
        ? utils.row.searchRows.getInfiniteData(searchQueryInput)
        : null;

      // Optimistic update for default query
      utils.row.getByTableIdInfinite.setInfiniteData(queryInput, (data) => {
        if (!data) return data;
        return {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((item) => {
              if (item.id !== rowId) return item;
              const currentJson = (item.data as Prisma.JsonObject | null) ?? {};
              const nextJson: Prisma.JsonObject = { ...currentJson };
              if (valueToPersist === null) delete nextJson[columnId];
              else nextJson[columnId] = valueToPersist;
              return { ...item, data: nextJson };
            }),
          })),
        };
      });

      // Optimistic update for search query (if active)
      if (searchQueryInput) {
        utils.row.searchRows.setInfiniteData(searchQueryInput, (data) => {
          if (!data) return data;
          return {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.map((item) => {
                if (item.id !== rowId) return item;
                const currentJson = (item.data as Prisma.JsonObject | null) ?? {};
                const nextJson: Prisma.JsonObject = { ...currentJson };
                if (valueToPersist === null) delete nextJson[columnId];
                else nextJson[columnId] = valueToPersist;
                return { ...item, data: nextJson };
              }),
            })),
          };
        });
      }

      const key = `${rowId}:${columnId}`;
      const currentVersion = (persistVersionRef.current.get(key) ?? 0) + 1;
      persistVersionRef.current.set(key, currentVersion);
      lastPersistedRef.current.set(key, valueToPersist === null ? null : value);

      // Mark header as saving
      inFlightCountRef.current += 1;
      onSavingStateChange?.("saving");

      updateCell.mutate(
        { rowId, columnId, value: valueToPersist },
        {
          onSuccess: (updatedRow) => {
            const v = persistVersionRef.current.get(key);
            if (v !== currentVersion) return; // stale response, ignore

            // Normalize to server value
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
                      return { ...item, data: normalizedData };
                    }),
                  })),
                };
              },
            );

            if (searchQueryInput) {
              utils.row.searchRows.setInfiniteData(
                searchQueryInput,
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
                        return { ...item, data: normalizedData };
                      }),
                    })),
                  };
                },
              );
            }
          },
          onError: () => {
            const v = persistVersionRef.current.get(key);
            if (v !== currentVersion) return; // newer change exists; don't rollback
            utils.row.getByTableIdInfinite.setInfiniteData(
              queryInput,
              previousInfinite ?? undefined,
            );
            if (searchQueryInput) {
              utils.row.searchRows.setInfiniteData(
                searchQueryInput,
                previousSearchInfinite ?? undefined,
              );
            }
          },
          onSettled: () => {
            // heal any drift lazily
            void utils.row.getByTableIdInfinite.invalidate(queryInput, {
              refetchType: "inactive",
            });
            // if no more requests in flight, show Saved after a short delay
            inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1);
            if (inFlightCountRef.current === 0) {
              if (savingVisualTimerRef.current) {
                clearTimeout(savingVisualTimerRef.current);
              }
              savingVisualTimerRef.current = setTimeout(() => {
                onSavingStateChange?.("saved");
                savingVisualTimerRef.current = null;
              }, 1000);
            }
          },
        },
      );
    },
    [queryInput, searchQueryInput, updateCell, utils, onSavingStateChange],
  );

  const schedulePersistCellValue = useCallback(
    (rowId: string, columnId: string, value: string) => {
      const key = `${rowId}:${columnId}`;
      const existing = persistTimersRef.current.get(key);
      if (existing) clearTimeout(existing);
      const timer = setTimeout(() => {
        persistTimersRef.current.delete(key);
        persistCellValue(rowId, columnId, value);
      }, 250);
      persistTimersRef.current.set(key, timer);
    },
    [persistCellValue],
  );

  const commitEditing = useCallback(
    (
      nextCell?: { rowId: string; columnId: string } | null,
      options?: { refocus?: boolean },
    ) => {
      if (!editingCell) return;

      const { rowId, columnId } = editingCell;
      const currentCell = { rowId, columnId };
      const currentRows = gridRows;
      const currentRow = currentRows.find((row) => row.id === rowId);
      if (!currentRow) {
        setEditingCell(null);
        setEditingValue("");
        setValidationError(null);
        return;
      }

      // Validate number columns
      const column = columns.find((col) => col.id === columnId);
      if (column?.type === "number" && editingValue.trim().length > 0) {
        const numValue = parseFloat(editingValue.trim());
        if (isNaN(numValue)) {
          setValidationError("Please enter a number");
          return;
        }
      }

      const previousRawValue = currentRow.data[columnId];
      const previousValue =
        typeof previousRawValue === "number" ||
        typeof previousRawValue === "string"
          ? String(previousRawValue)
          : "";
      const hasChanged = previousValue !== editingValue;

      if (nextCell) {
        const nextRow = gridRows.find(
          (row) => row.id === nextCell.rowId,
        );
        const nextRawValue = nextRow?.data[nextCell.columnId];
        const nextValue =
          typeof nextRawValue === "number" || typeof nextRawValue === "string"
            ? String(nextRawValue)
            : "";
        setFocusedCellState(nextCell);
        setEditingCell(nextCell);
        setEditingValue(nextValue);
        setValidationError(null);
      } else {
        setEditingCell(null);
        setEditingValue("");
        setValidationError(null);
        const shouldRefocus = options?.refocus ?? true;
        if (shouldRefocus) {
          focusCell(currentCell);
        }
      }

      if (!hasChanged) {
        return;
      }
      // Flush any scheduled debounce and persist if not yet persisted
      const key = `${rowId}:${columnId}`;
      const existing = persistTimersRef.current.get(key);
      if (existing) {
        clearTimeout(existing);
        persistTimersRef.current.delete(key);
      }
      const last = lastPersistedRef.current.get(key);
      const nextComparable = editingValue.length === 0 ? null : editingValue;
      if (nextComparable !== (last ?? null)) {
        persistCellValue(rowId, columnId, editingValue);
      }
    },
    [
      columns,
      editingCell,
      editingValue,
      focusCell,
      gridRows,
      onSavingStateChange,
      persistCellValue,
      persistTimersRef,
      lastPersistedRef,
      setFocusedCellState,
      queryInput,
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

  const columnDefs = useMemo<ColumnDef<RowRecord>[]>(() => {
    const rowNumberColumn: ColumnDef<RowRecord> = {
      id: "__row_number",
      size: 48,
      enableResizing: false,
      header: () => (
        <div className="flex h-full items-center justify-center">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-blue-500 focus:ring-blue-200"
          />
        </div>
      ),
      cell: ({ row }) => {
        const rowMatches = matchLookup.get(row.original.id);
        const isMatchRow = isSearching && rowMatches && rowMatches.size > 0;
        const baseClasses =
          "flex w-full min-h-[32px] items-center justify-center px-2 text-xs font-medium transition-colors";
        const colorClasses = isMatchRow ? "text-slate-500" : "text-slate-400";
        return (
          <div className={`${baseClasses} ${colorClasses}`}>
            {row.index + 1}
          </div>
        );
      },
    };

    const generated = columns.map((column) => ({
      id: column.id,
      size: 180,
      minSize: 60,
      header: () => {
        const isSelected = selectedColumnId === column.id;
        const isSorted = sortBy?.some((s) => s.columnId === column.id);
        const isFiltered = highlightedSet.has(column.id);
        return (
          <div className="relative h-full w-full">
            <div
              className={`pointer-events-none absolute top-0 left-0 h-full w-full rounded-[8px] border transition ${
                isSelected
                  ? "border-blue-500"
                  : isSorted
                    ? "border-slate-200"
                    : "border-slate-200"
              }`}
            />
            <button
              type="button"
              onClick={() => handleColumnSelect(column.id)}
              onDoubleClick={(event) =>
                openColumnEditor(column, event.currentTarget)
              }
              className={`relative z-10 flex h-full w-full items-center gap-2 rounded-[6px] px-3 py-2 text-[11px] font-semibold tracking-wide transition focus:ring-2 focus:ring-blue-400 focus:outline-none ${
                isSelected
                  ? "bg-blue-50 text-blue-700"
                  : isFiltered
                    ? "bg-[#f6fcf9] text-slate-600 hover:bg-[#eefbf4]"
                    : isSorted
                      ? "bg-[#fdf9f8] text-slate-700"
                      : "bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              <ColumnTypeIcon type={column.type} />
              <span className="truncate">{column.name}</span>
            </button>
          </div>
        );
      },
      cell: ({ row }: { row: { original: RowRecord; index: number } }) => {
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
        
        const isFocused =
          focusedCell?.rowId === row.original.id &&
          focusedCell.columnId === column.id;
        const rowMatches = matchLookup.get(row.original.id);
        const cellMatches =
          !!rowMatches && rowMatches.has(column.id) && isSearching;
        const isActiveMatch =
          cellMatches &&
          matchCells[activeMatchIndex]?.rowId === row.original.id &&
          matchCells[activeMatchIndex]?.columnId === column.id;
        const isSelectedColumn = selectedColumnId === column.id;
        const isSortedColumn = sortBy?.some((s) => s.columnId === column.id);
        const textClass = cellMatches
          ? isActiveMatch
            ? "text-amber-900"
            : "text-amber-800"
          : isSelectedColumn
            ? "text-blue-700"
            : isSortedColumn
              ? "text-slate-700"
              : "";
        const outlineClass =
          isSelectedColumn && row.index === 0
            ? "outline outline-2 outline-blue-500 outline-offset-[-2px]"
            : "";

        if (isEditing) {
          return (
            <div className="relative w-full">
              <input
                autoFocus
                ref={(node) => registerCellRef(cellKey, node)}
                value={editingValue}
                inputMode={column.type === "number" ? "decimal" : undefined}
                onPaste={(event) => {
                  if (column.type === "number") {
                    const text = (
                      event.clipboardData?.getData("text") ?? ""
                    ).trim();
                    const isValid = /^-?\d*(\.\d*)?$/.test(text);
                    if (!isValid) {
                      event.preventDefault();
                      setValidationError("Please enter a number");
                    }
                  }
                  suppressRefocusOnBlurRef.current = false;
                }}
                onChange={(event) => {
                  const next = event.target.value;
                  if (column.type === "number") {
                    const isValid = /^-?\d*(\.\d*)?$/.test(next);
                    if (!isValid) {
                      setValidationError("Please enter a number");
                      return;
                    }
                  }
                  setEditingValue(next);
                  setValidationError(null);
                  // Persist onChange (debounced). For numbers, only when value is complete or empty
                  if (column.type === "number") {
                    const trimmed = next.trim();
                    if (trimmed.length === 0) {
                      schedulePersistCellValue(row.original.id, column.id, "");
                    } else {
                      const complete = /^-?\d+(?:\.\d+)?$/.test(trimmed);
                      if (complete) {
                        schedulePersistCellValue(row.original.id, column.id, next);
                      }
                    }
                  } else {
                    schedulePersistCellValue(row.original.id, column.id, next);
                  }
                }}
                onBlur={() => {
                  commitEditing(null, {
                    refocus: !suppressRefocusOnBlurRef.current,
                  });
                  suppressRefocusOnBlurRef.current = false;
                }}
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
                className={`w-full px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 ${
                  validationError ? "border-b-2 border-b-blue-500" : ""
                }`}
              />
              {validationError && (
                <div className="absolute top-full left-0 z-50 mt-1 rounded-md border border-blue-500 bg-white px-3 py-2 text-xs text-slate-700 shadow-lg">
                  {validationError}
                </div>
              )}
            </div>
          );
        }

        return (
          <div
            ref={(node) => registerCellRef(cellKey, node)}
            role="button"
            tabIndex={isFocused ? 0 : -1}
            onMouseDown={(event) => {
              event.preventDefault();
              setSelectedColumnId(null);
              suppressRefocusOnBlurRef.current = true;
              focusCell({ rowId: row.original.id, columnId: column.id });
            }}
            onClick={() => {
              setSelectedColumnId(null);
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
                moveFocus(event.shiftKey ? "left" : "right", true);
              }
            }}
            className={`relative h-full min-h-[32px] w-full border border-transparent px-3 py-1.5 pr-7 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isFocused
                ? "border-blue-500 ring-2 ring-blue-400 ring-offset-1"
                : ""
            } ${outlineClass} ${textClass}`}
          >
            <span className="block truncate text-ellipsis whitespace-nowrap">
              {displayValue}
            </span>
          </div>
        );
      },
    }));

    const addColumn: ColumnDef<RowRecord> = {
      id: "__add_column",
      size: 60,
      enableResizing: false,
      header: () => (
        <button
          type="button"
          onClick={(event) => openAddColumnModal(event.currentTarget)}
          className="flex h-8 w-8 items-center justify-center rounded-lg border-none bg-transparent text-slate-400 transition hover:text-slate-600"
          title="Add column"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            className="icon flex-none"
            style={{ shapeRendering: "geometricPrecision" as const }}
          >
            <use fill="currentColor" href="/icons/icon_definitions.svg#Plus" />
          </svg>
        </button>
      ),
      cell: () => <div className="h-[32px]" />,
    };

    return [rowNumberColumn, ...generated, addColumn];
  }, [
    cancelEditing,
    columnIds,
    columns,
    commitEditing,
    editingCell?.columnId,
    editingCell?.rowId,
    editingValue,
    focusCell,
    focusedCell?.columnId,
    focusedCell?.rowId,
    getAdjacentCell,
    openAddColumnModal,
    matchCells,
    matchLookup,
    moveFocus,
    registerCellRef,
    setFocusedCellState,
    startEditing,
    isSearching,
    activeMatchIndex,
    handleColumnSelect,
    selectedColumnId,
    openColumnEditor,
    sortBy,
    validationError,
  ]);

  const [columnSizing, setColumnSizing] = useState<ColumnSizingState>({});

  useEffect(() => {
    if (columns.length === 0) return;
    if (Object.keys(columnSizing).length > 0) return;
    const initial = columns.reduce<ColumnSizingState>(
      (acc, c) => {
        acc[c.id] = 180;
        return acc;
      },
      { __row_number: 48, __add_column: 60 } as ColumnSizingState,
    );
    setColumnSizing(initial);
  }, [columns, columnSizing]);

  const table = useReactTable({
    data: gridRows,
    columns: columnDefs,
    state: { columnVisibility, columnSizing },
    getCoreRowModel: getCoreRowModel(),
    enableColumnResizing: true,
    columnResizeMode: "onChange",
    onColumnSizingChange: setColumnSizing,
    defaultColumn: { size: 180, minSize: 60 },
  });

  const tableRows = table.getRowModel().rows;

  const visibleColumns = table.getVisibleLeafColumns();
  const totalTableWidth = useMemo(
    () => visibleColumns.reduce((sum, col) => sum + col.getSize(), 0),
    [visibleColumns],
  );

  const rowVirtualizer = useVirtualizer<HTMLDivElement, Element>({
    count: tableRows.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 32,
    overscan: 10,
  });

  rowVirtualizerRef.current = rowVirtualizer;

  const virtualItems = rowVirtualizer.getVirtualItems();
  const paddingTop = virtualItems.length > 0 ? virtualItems[0]!.start : 0;
  const paddingBottom = Math.max(
    0,
    rowVirtualizer.getTotalSize() -
      (virtualItems.length > 0
        ? virtualItems[virtualItems.length - 1]!.end
        : 0),
  );

  const HEADER_HEIGHT = 32;
  const ROW_HEIGHT = 32;
  const PAGE_SIZE = 500; // keep in sync with queryInput.limit
  const PREFETCH_REMAINING_ROWS = 1500; // Fetch when 1500 rows (3 pages) remain - very aggressive
  const ghostAreaTop = HEADER_HEIGHT + rowVirtualizer.getTotalSize();

  // Row-based prefetch trigger: fetch when user scrolls past threshold
  // Also detects fast scrolling and prefetches even more aggressively
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root) return;

    let lastScrollTop = root.scrollTop;
    let lastScrollTime = Date.now();

    const checkScrollPosition = () => {
      const scrollTop = root.scrollTop;
      const scrollHeight = root.scrollHeight;
      const clientHeight = root.clientHeight;
      const scrolled = scrollTop + clientHeight;
      const remaining = scrollHeight - scrolled;
      
      // Convert remaining pixels to approximate row count
      const remainingRows = Math.floor(remaining / ROW_HEIGHT);
      
      // Detect scroll velocity (pixels per millisecond)
      const now = Date.now();
      const timeDelta = now - lastScrollTime;
      const scrollDelta = Math.abs(scrollTop - lastScrollTop);
      const velocity = timeDelta > 0 ? scrollDelta / timeDelta : 0;
      
      lastScrollTop = scrollTop;
      lastScrollTime = now;
      
      // If scrolling FAST (>1 pixel/ms), use even more aggressive threshold
      const effectiveThreshold = velocity > 1 
        ? PREFETCH_REMAINING_ROWS * 2 // Double the threshold when scrolling fast
        : PREFETCH_REMAINING_ROWS;
      
      // Fetch when fewer than threshold rows remain
      if (remainingRows <= effectiveThreshold) {
        void maybeFetchMore();
      }
    };

    root.addEventListener("scroll", checkScrollPosition, { passive: true });
    root.addEventListener("touchmove", checkScrollPosition, { passive: true });
    const ro = new ResizeObserver(() => checkScrollPosition());
    ro.observe(root);
    
    // Check immediately in case we need to fetch
    checkScrollPosition();

    return () => {
      root.removeEventListener("scroll", checkScrollPosition as EventListener);
      root.removeEventListener("touchmove", checkScrollPosition as EventListener);
      ro.disconnect();
    };
  }, [maybeFetchMore, rowsData.length]);

  // Removed: prewarm is now handled by initial prefetch below

  // Initial load: fetch first page (500 rows), then AGGRESSIVELY fetch 9 more pages (4500 rows)
  // Total buffered: 5000 rows (10 pages) - should eliminate all loading states
  useEffect(() => {
    if (didInitialTopOffRef.current) return;
    const pages = activeQuery.data?.pages?.length ?? 0;
    if (!activeQuery.isSuccess || pages === 0) return;
    const run = async () => {
      if (didInitialTopOffRef.current) return;
      didInitialTopOffRef.current = true;
      
      // ULTRA AGGRESSIVE: prefetch 9 more pages (4500 rows)
      // This gives us 5000 total rows: 500 (initial) + 4500 (prefetch)
      for (let i = 0; i < 9; i++) {
        if (!hasNextPageRef.current) break;
        if (isFetchingNextPageRef.current) break;
        fetchInProgressRef.current = true;
        try {
          await fetchNextPageRef.current?.();
        } finally {
          fetchInProgressRef.current = false;
        }
      }
    };
    // Small delay to let initial render complete, then prefetch
    const timer = setTimeout(() => void run(), 50);
    return () => clearTimeout(timer);
  }, [activeQuery.isSuccess, activeQuery.data?.pages?.length]);

  // Continuous prefetching: whenever we enter a new page, prefetch MULTIPLE pages ahead
  const lastPrefetchedPageRef = useRef(0);
  useEffect(() => {
    // Reset when context changes
    lastPrefetchedPageRef.current = 0;
  }, [tableId, isSearching]);
  useEffect(() => {
    if (!activeQuery.isSuccess) return;
    const topIndex = virtualItems[0]?.index ?? 0;
    const currentPageInView = Math.floor(topIndex / PAGE_SIZE); // 0-based
    const pagesLoaded = activeQuery.data?.pages?.length ?? 0;
    
    // When we enter a new page that we haven't triggered prefetch for yet
    // Prefetch 3 pages at once to stay way ahead
    if (
      currentPageInView > lastPrefetchedPageRef.current &&
      hasNextPageRef.current &&
      !isFetchingNextPageRef.current &&
      !fetchInProgressRef.current
    ) {
      lastPrefetchedPageRef.current = currentPageInView;
      fetchInProgressRef.current = true;
      void (async () => {
        try {
          // Fetch 3 pages ahead when entering new page
          for (let i = 0; i < 3; i++) {
            if (!hasNextPageRef.current) break;
            await fetchNextPageRef.current?.();
          }
        } finally {
          fetchInProgressRef.current = false;
        }
      })();
    }
  }, [virtualItems, activeQuery.isSuccess, activeQuery.data?.pages?.length]);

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

  if (isSearching && !rowsLoading && gridRows.length === 0) {
    return (
      <div className="flex min-h-32 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-sm font-medium text-slate-700">No results found</p>
        <p className="mt-1 text-xs text-slate-500">
          No rows match &quot;{trimmedSearch}&quot;
        </p>
      </div>
    );
  }

  const handleAddRow = () => {
    createRow.mutate({ tableId });
  };

  return (
    <>
      {addColumnPopover ? (
        <div
          className="fixed inset-0 z-40"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeAddColumnModal();
            }
          }}
        >
          <div
            onMouseDown={(event) => event.stopPropagation()}
            className="absolute rounded-xl border border-slate-200 bg-white shadow-[0_18px_40px_rgba(15,23,42,0.18)]"
            style={{
              top: addColumnPopover.anchor.top,
              left: addColumnPopover.anchor.left,
              width: Math.max(addColumnPopover.anchor.width, 360),
            }}
            ref={(node) => {
              if (node) {
                const { innerWidth, innerHeight } = window;
                const rect = node.getBoundingClientRect();
                let nextTop = rect.top;
                let nextLeft = rect.left;
                if (rect.right > innerWidth - 16) {
                  nextLeft = innerWidth - rect.width - 16;
                }
                if (rect.bottom > innerHeight - 16) {
                  nextTop = Math.max(16, innerHeight - rect.height - 16);
                }
                if (nextTop !== rect.top || nextLeft !== rect.left) {
                  node.style.top = `${nextTop}px`;
                  node.style.left = `${nextLeft}px`;
                }
              }
            }}
          >
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Create field
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Give your new column a name and choose its type.
              </p>
            </div>
            <div className="space-y-4 px-6 py-5">
              <div>
                <label className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  Field name
                </label>
                <input
                  ref={addColumnInputRef}
                  value={newColumnName}
                  onChange={(event) => setNewColumnName(event.target.value)}
                  placeholder="Field name"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  Type
                </label>
                <select
                  value={newColumnType}
                  onChange={(event) =>
                    setNewColumnType(event.target.value as "text" | "number")
                  }
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                >
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={closeAddColumnModal}
                className="text-sm font-medium text-slate-500 transition hover:text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateColumn}
                className="rounded-lg bg-blue-600 px-6 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                Create field
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {columnEditor ? (
        <div
          className="fixed inset-0 z-40"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeColumnEditor();
            }
          }}
        >
          <div
            onMouseDown={(event) => event.stopPropagation()}
            className="absolute rounded-xl border border-slate-200 bg-white shadow-[0_18px_40px_rgba(15,23,42,0.18)] transition-transform duration-150"
            style={{
              top: columnEditor.anchor.top,
              left: columnEditor.anchor.left,
              width: Math.max(columnEditor.anchor.width, 360),
            }}
            ref={(node) => {
              if (node) {
                const { innerWidth, innerHeight } = window;
                const rect = node.getBoundingClientRect();
                let nextTop = rect.top;
                let nextLeft = rect.left;
                if (rect.right > innerWidth - 16) {
                  nextLeft = innerWidth - rect.width - 16;
                }
                if (rect.bottom > innerHeight - 16) {
                  nextTop = Math.max(16, innerHeight - rect.height - 16);
                }
                if (nextTop !== rect.top || nextLeft !== rect.left) {
                  node.style.top = `${nextTop}px`;
                  node.style.left = `${nextLeft}px`;
                }
              }
            }}
          >
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Field settings
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Update the column name and type.
              </p>
            </div>
            <div className="space-y-4 px-6 py-5">
              <div>
                <label className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  Field name
                </label>
                <input
                  ref={editColumnInputRef}
                  value={editColumnName}
                  onChange={(event) => setEditColumnName(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  Type
                </label>
                <select
                  value={editColumnType}
                  onChange={(event) =>
                    setEditColumnType(event.target.value as "text" | "number")
                  }
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                >
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={closeColumnEditor}
                className="text-sm font-medium text-slate-500 transition hover:text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveColumnEditor()}
                disabled={updateColumn.isPending}
                className="rounded-lg bg-blue-600 px-6 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {updateColumn.isPending ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div className="h-full overflow-x-auto bg-slate-50">
        <div
          ref={scrollContainerRef}
          className="relative h-full overflow-y-auto bg-slate-50"
          onClick={(event) => {
            if (event.target === scrollContainerRef.current) {
              setSelectedColumnId(null);
            }
          }}
        >
          <table
            className="relative z-10 table-fixed border-collapse bg-white text-sm text-slate-800"
            style={{ width: totalTableWidth }}
          >
            <colgroup>
              {visibleColumns.map((c) => (
                <col
                  key={c.id}
                  style={{
                    width: c.getSize(),
                    minWidth: c.getSize(),
                    maxWidth: c.getSize(),
                  }}
                />
              ))}
            </colgroup>
            <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_rgba(226,232,240,1)]">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const isSelectedHeader =
                      selectedColumnId === header.column.id;
                    const isFilteredHeader = highlightedSet.has(
                      header.column.id,
                    );
                    const isSortedHeader = sortBy?.some(
                      (s) => s.columnId === header.column.id,
                    );
                    const isAddHeader = header.column.id === "__add_column";
                    const dataLeafColumns = visibleColumns.filter(
                      (c) => c.id !== "__add_column",
                    );
                    const lastDataHeaderId =
                      dataLeafColumns[dataLeafColumns.length - 1]?.id;
                    const isLastDataHeader =
                      header.column.id === lastDataHeaderId;
                    return (
                      <th
                        key={header.id}
                        className={`relative p-0 text-left align-middle ${
                          isAddHeader
                            ? "border-r border-b border-l border-slate-200 bg-white"
                            : isSelectedHeader
                              ? `border ${isLastDataHeader ? "border-t border-l" : ""} border-blue-500 bg-blue-50`
                              : isFilteredHeader
                                ? `border ${isLastDataHeader ? "border-t border-l" : ""} border-slate-200 bg-[#f6fcf9]`
                                : isSortedHeader
                                  ? `border ${isLastDataHeader ? "border-t border-l" : ""} border-slate-200 bg-[#fdf9f8]`
                                  : `border ${isLastDataHeader ? "border-t border-l" : ""} border-slate-200 bg-white`
                        }`}
                        style={{
                          width: header.getSize(),
                          minWidth: header.getSize(),
                          maxWidth: header.getSize(),
                        }}
                      >
                        <div
                          className={
                            isAddHeader
                              ? "flex h-[32px] w-full items-center justify-center overflow-hidden"
                              : "overflow-hidden"
                          }
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                        </div>
                        {!isAddHeader && header.column.getCanResize() ? (
                          <div
                            onMouseDown={header.getResizeHandler()}
                            onTouchStart={header.getResizeHandler()}
                            className="absolute top-0 right-0 z-20 -mr-2 h-full w-4 cursor-col-resize touch-none select-none"
                            role="separator"
                            aria-orientation="vertical"
                          />
                        ) : null}
                        {!isAddHeader && !isLastDataHeader ? (
                          <div className="pointer-events-none absolute top-0 right-0 z-10 h-full w-px bg-slate-200" />
                        ) : null}
                      </th>
                    );
                  })}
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
                    {(() => {
                      const dataLeafColumns = visibleColumns.filter(
                        (c) => c.id !== "__add_column",
                      );
                      const lastDataColumnId =
                        dataLeafColumns[dataLeafColumns.length - 1]?.id;
                      const rowMatches = matchLookup.get(row.original.id);
                      const isRowMatchHighlighted =
                        isSearching && rowMatches && rowMatches.size > 0;
                      return row.getVisibleCells().map((cell) => {
                        const isSortedCell = sortBy?.some(
                          (s) => s.columnId === cell.column.id,
                        );
                        const isAddCol = cell.column.id === "__add_column";
                        const isLastDataCol =
                          cell.column.id === lastDataColumnId;
                        const isRowNumberCol =
                          cell.column.id === "__row_number";
                        const cellMatchesInRow =
                          !!rowMatches &&
                          rowMatches.has(cell.column.id) &&
                          isSearching;
                        const isActiveMatchCell =
                          cellMatchesInRow &&
                          matchCells[activeMatchIndex]?.rowId ===
                            row.original.id &&
                          matchCells[activeMatchIndex]?.columnId ===
                            cell.column.id;
                        const isSelectedCol =
                          selectedColumnId === cell.column.id;
                        const isFilteredCol = highlightedSet.has(
                          cell.column.id,
                        );
                        const bgClass = isAddCol
                          ? "bg-slate-50"
                          : isRowNumberCol && isRowMatchHighlighted
                            ? "bg-amber-100"
                            : cellMatchesInRow
                              ? isActiveMatchCell
                                ? "bg-amber-200"
                                : "bg-amber-100"
                              : isSortedCell
                                ? "bg-[#fff2ea]"
                                : isSelectedCol
                                  ? "bg-blue-50"
                                  : isFilteredCol
                                    ? "bg-[#ebfbec]"
                                    : "bg-white";
                        if (isAddCol) {
                          return (
                            <td
                              key={cell.id}
                              className="border-l border-slate-200 bg-slate-50 p-0"
                              style={{
                                width: cell.column.getSize(),
                                minWidth: cell.column.getSize(),
                                maxWidth: cell.column.getSize(),
                              }}
                            />
                          );
                        }
                        return (
                          <td
                            key={cell.id}
                            className={`p-0 first:border-l ${
                              isLastDataCol
                                ? "border-y border-r-0 border-l border-slate-200"
                                : selectedColumnId === cell.column.id &&
                                    row.index === 0
                                  ? "border border-blue-500"
                                  : isFilteredCol
                                    ? "border border-slate-200"
                                    : isSortedCell
                                      ? "border border-slate-200"
                                      : "border border-slate-200"
                            } ${bgClass}`}
                            style={{
                              width: cell.column.getSize(),
                              minWidth: cell.column.getSize(),
                              maxWidth: cell.column.getSize(),
                            }}
                          >
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </td>
                        );
                      });
                    })()}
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
                    className={`px-1 ${
                      column.id === "__add_column"
                        ? "border-l border-slate-200 bg-slate-50"
                        : index === 0
                          ? "border-t border-b border-l border-slate-200 bg-white"
                          : "border-t border-b border-slate-200"
                    } ${
                      // add right border on the last real data column only in this last row
                      visibleColumns[visibleColumns.length - 1]?.id ===
                        "__add_column" &&
                      index === visibleColumns.length - 2 &&
                      column.id !== "__add_column"
                        ? "border-r border-slate-200"
                        : index === visibleColumns.length - 1
                          ? "border-r-0"
                          : ""
                    }`}
                    style={{
                      width: column.getSize(),
                      minWidth: column.getSize(),
                    }}
                  >
                    {index === 0 ? (
                      <button
                        type="button"
                        onClick={handleAddRow}
                        className="flex h-[32px] w-full items-center justify-center bg-transparent text-slate-400 transition hover:text-slate-600 focus:ring-0 focus:outline-none"
                        title="Add row"
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 16 16"
                          className="icon flex-none"
                          style={{
                            shapeRendering: "geometricPrecision" as const,
                          }}
                        >
                          <use
                            fill="currentColor"
                            href="/icons/icon_definitions.svg#Plus"
                          />
                        </svg>
                      </button>
                    ) : null}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          {/* Header right gutter overlay only (no extra border line, no white) */}
          <div className="pointer-events-none sticky top-0 right-0 left-0 z-20 h-0">
            <div
              className="absolute right-0 left-0"
              style={{ top: 0, height: HEADER_HEIGHT }}
            >
              <div
                className="absolute top-0 right-0 bottom-0 bg-slate-50"
                style={{ left: totalTableWidth }}
              />
            </div>
          </div>
          <div ref={sentinelRef} aria-hidden style={{ height: 1 }} />
          <div
            className="pointer-events-none absolute inset-x-0 z-0 bg-slate-50"
            style={{ top: ghostAreaTop, bottom: 0 }}
          />
          <div
            className="pointer-events-none absolute top-0 right-0 bottom-0 z-0 bg-slate-50"
            style={{ left: totalTableWidth }}
          />
        </div>
      </div>
    </>
  );
}
