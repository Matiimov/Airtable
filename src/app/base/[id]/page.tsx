"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { signOut } from "next-auth/react";

import { TableGrid, type SavingStatus } from "./_components/table-grid";
import { HOME_HTML } from "./_components/raw-html";
import { api } from "@/trpc/react";

export default function BasePage() {
  const utils = api.useUtils();
  const params = useParams();
  const rawId = params?.id;
  const baseId = useMemo(
    () => (Array.isArray(rawId) ? rawId[0] : rawId),
    [rawId],
  );
  // Auth is enforced by middleware; no client-side redirects required.

  const {
    data: base,
    isLoading,
    isError,
  } = api.base.getById.useQuery(
    { id: baseId ?? "" },
    {
      enabled: !!baseId,
      retry: false,
    },
  );

  // Mark this base as opened so Home shows fresh relative time
  const touchOpened = api.base.touchOpened.useMutation({
    onSuccess: async () => {
      await utils.base.getAll.invalidate();
    },
  });
  useEffect(() => {
    if (!baseId) return;
    touchOpened.mutate({ id: baseId });
  }, [baseId]);

  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  useEffect(() => {
    if (base?.tables?.length) {
      setSelectedTableId((prev) => prev ?? base.tables[0]!.id);
    }
  }, [base?.tables]);

  const tableId = selectedTableId ?? base?.tables?.[0]?.id;
  const { data: columns = [] } = api.column.getByTableId.useQuery(
    { tableId: tableId ?? "" },
    { enabled: !!tableId },
  );

  const baseName = base?.name ?? "Untitled Base";
  const baseInitials = baseName.slice(0, 2).toUpperCase();
  const userInitial =
    base?.user?.name?.at(0)?.toUpperCase() ??
    base?.user?.email?.at(0)?.toUpperCase() ??
    "U";
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [savingStatus, setSavingStatus] = useState<SavingStatus>("idle");
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [matchSummary, setMatchSummary] = useState({
    totalCells: 0,
    recordCount: 0,
  });
  const [activeMatchIndex, setActiveMatchIndex] = useState(-1);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const hideContainerRef = useRef<HTMLDivElement | null>(null);
  const sortContainerRef = useRef<HTMLDivElement | null>(null);
  const filterContainerRef = useRef<HTMLDivElement | null>(null);
  const addMenuContainerRef = useRef<HTMLDivElement | null>(null);
  const [sortBy, setSortBy] = useState<
    Array<{
      columnId: string;
      direction: "asc" | "desc";
    }>
  >([]);
  // Keep a base-level, table-agnostic representation of sort rules by COLUMN NAME
  // so we can remap them to each table's column IDs when switching tables.
  const [sortByNames, setSortByNames] = useState<
    Array<{ name: string; direction: "asc" | "desc" }>
  >([]);
  const [sortEditorOpen, setSortEditorOpen] = useState(false);
  const [hideOpen, setHideOpen] = useState(false);
  const [hideSearch, setHideSearch] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterRules, setFilterRules] = useState<
    Array<{
      id: string;
      columnId: string | null;
      op: string;
      value: string;
      join?: "and" | "or"; // join with the previous rule (undefined for first)
    }>
  >([]);
  // Name-based filters so we can remap across tables within the same base
  const [filterRulesByName, setFilterRulesByName] = useState<
    Array<{
      id: string;
      name: string;
      op: string;
      value: string;
      join?: "and" | "or";
    }>
  >([]);
  const [filterFieldMenuOpen, setFilterFieldMenuOpen] = useState<string | null>(
    null,
  );
  const [filterOpMenuOpen, setFilterOpMenuOpen] = useState<string | null>(null);
  const [filterJoinMenuOpen, setFilterJoinMenuOpen] = useState<string | null>(
    null,
  );
  const [filterFieldSearch, setFilterFieldSearch] = useState("");
  const [hiddenColumnIds, setHiddenColumnIds] = useState<string[]>([]);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [newTableOpen, setNewTableOpen] = useState(false);
  const [newTableName, setNewTableName] = useState("");
  // Sort editor: anchored add menu state
  const [addSortMenuOpen, setAddSortMenuOpen] = useState(false);
  const [addSortSearch, setAddSortSearch] = useState("");
  // Sort chooser: inline search
  const [sortChooserSearch, setSortChooserSearch] = useState("");
  // Sort editor: direction dropdown per-row
  const [sortDirMenuOpen, setSortDirMenuOpen] = useState<string | null>(null);
  const [autoSort, setAutoSort] = useState(false);
  const [viewSidebarTop, setViewSidebarTop] = useState(0);
  const [viewSidebarLeft, setViewSidebarLeft] = useState(0);
  const viewBarRef = useRef<HTMLDivElement | null>(null);
  const [viewSidebarPinned, setViewSidebarPinned] = useState(false);
  const [viewSidebarButtonHover, setViewSidebarButtonHover] = useState(false);
  const [viewSidebarPanelHover, setViewSidebarPanelHover] = useState(false);
  const viewSidebarHoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const viewSidebarVisible =
    viewSidebarPinned || viewSidebarButtonHover || viewSidebarPanelHover;
  const viewSidebarRef = useRef<HTMLDivElement | null>(null);
  const [createViewMenuOpen, setCreateViewMenuOpen] = useState(false);
  const [createViewMenuPos, setCreateViewMenuPos] = useState({
    top: 0,
    left: 0,
  });
  const createViewButtonRef = useRef<HTMLButtonElement | null>(null);
  const createViewMenuRef = useRef<HTMLDivElement | null>(null);
  const [createGridDialogOpen, setCreateGridDialogOpen] = useState(false);
  const [viewEditMode, setViewEditMode] = useState<
    "collaborative" | "personal" | "locked"
  >("collaborative");
  const createGridDialogRef = useRef<HTMLDivElement | null>(null);
  const [createGridDialogPos, setCreateGridDialogPos] = useState<{
    top: number;
    left: number;
  }>({ top: 0, left: 0 });
  const createTable = api.table.create.useMutation();
  const generateBulk = api.row.generateBulk.useMutation({
    onSuccess: async (result, variables) => {
      // Invalidate queries to refresh data
      await utils.row.getByTableIdInfinite.invalidate({
        tableId: variables.tableId,
      });
      await utils.table.getRowCount.invalidate({ tableId: variables.tableId });
      console.info(
        `Generated ${result.created.toLocaleString()} rows for testing.`,
      );
    },
    onError: (error) => {
      console.error("Bulk generation failed:", error);
    },
  });

  const handleSavingStateChange = useCallback((status: SavingStatus) => {
    setSavingStatus((current) => (current === status ? current : status));
  }, []);

  useEffect(() => {
    if (savingStatus === "saved") {
      if (savedTimerRef.current) {
        clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = setTimeout(() => {
        setSavingStatus("idle");
        savedTimerRef.current = null;
      }, 5000);
    } else if (savedTimerRef.current) {
      clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
  }, [savingStatus]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) {
        clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (viewSidebarHoverTimerRef.current) {
        clearTimeout(viewSidebarHoverTimerRef.current);
        viewSidebarHoverTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350); // Optimized debounce timing to reduce network chatter
    return () => clearTimeout(handler);
  }, [searchInput]);

  useEffect(() => {
    if (searchOpen) {
      const id = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(id);
    }
  }, [searchOpen]);

  // Close Add/Hide/Sort popovers on outside click
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      // Add or import
      if (addMenuOpen || newTableOpen) {
        const container = addMenuContainerRef.current;
        if (container && !container.contains(target)) {
          setAddMenuOpen(false);
          setNewTableOpen(false);
        }
      }
      // Hide fields
      if (hideOpen) {
        const container = hideContainerRef.current;
        if (container && !container.contains(target)) {
          setHideOpen(false);
        }
      }
      // Sort (both chooser and editor)
      if (sortOpen || sortEditorOpen) {
        const container = sortContainerRef.current;
        if (container && !container.contains(target)) {
          setSortOpen(false);
          setSortEditorOpen(false);
          setAddSortMenuOpen(false);
          setSortDirMenuOpen(null);
        }
      }
      // Filter
      if (filterOpen) {
        const container = filterContainerRef.current;
        if (container && !container.contains(target)) {
          setFilterOpen(false);
          setFilterFieldMenuOpen(null);
          setFilterOpMenuOpen(null);
        }
      }
      // Create view menu
      if (createViewMenuOpen) {
        const button = createViewButtonRef.current;
        const menu = createViewMenuRef.current;
        if (
          button &&
          menu &&
          !button.contains(target) &&
          !menu.contains(target)
        ) {
          setCreateViewMenuOpen(false);
        }
      }
      // Create grid dialog
      if (createGridDialogOpen) {
        const dialog = createGridDialogRef.current;
        if (dialog && !dialog.contains(target)) {
          setCreateGridDialogOpen(false);
        }
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [
    addMenuOpen,
    newTableOpen,
    hideOpen,
    sortOpen,
    sortEditorOpen,
    filterOpen,
    createViewMenuOpen,
    createGridDialogOpen,
  ]);

  const viewQuery = api.view.getOrCreateDefaultByTableId.useQuery(
    { tableId: tableId ?? "" },
    { enabled: !!tableId },
  );
  const viewsListQuery = api.view.listByTableId.useQuery(
    { tableId: tableId ?? "" },
    { enabled: !!tableId },
  );
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const setHiddenColumnsMutation = api.view.setHiddenColumns.useMutation();
  const updateConfigMutation = api.view.updateConfig.useMutation();
  const createViewMutation = api.view.create.useMutation({
    onSuccess: (data) => {
      void viewsListQuery.refetch();
      setActiveViewId(data.id);
    },
  });
  const [newViewName, setNewViewName] = useState(
    `Grid ${(viewsListQuery.data?.length ?? 0) + 1}`,
  );

  useEffect(() => {
    if (viewQuery.data?.id && !activeViewId) {
      setActiveViewId(viewQuery.data.id);
    }
  }, [viewQuery.data?.id, activeViewId]);

  const activeView = viewsListQuery.data?.find((v) => v.id === activeViewId);

  const [isRestoringView, setIsRestoringView] = useState(false);

  useEffect(() => {
    if (!activeView) return;
    setIsRestoringView(true);
    const config = activeView.config as unknown as {
      hiddenColumnIds?: string[];
      filters?: Array<{ columnId: string; operator: string; value: string }>;
      sortBy?: Array<{ columnId: string; direction: "asc" | "desc" }>;
    };
    setHiddenColumnIds(config.hiddenColumnIds ?? []);
    setSortBy(config.sortBy ?? []);

    // Restore filter rules from config
    if (config.filters && config.filters.length > 0) {
      const restoredRules = config.filters.map((f, idx) => ({
        id: `filter-${Date.now()}-${idx}`,
        columnId: f.columnId,
        op: f.operator,
        value: f.value,
        join: idx > 0 ? ("and" as const) : undefined,
      }));
      setFilterRules(restoredRules);
    } else {
      setFilterRules([]);
    }
    setTimeout(() => setIsRestoringView(false), 100);
  }, [activeView?.id, activeView?.config]);

  const persistHiddenColumns = useCallback(
    (next: string[]) => {
      if (!activeViewId) {
        setHiddenColumnIds(next);
        return;
      }
      const previous = hiddenColumnIds;
      setHiddenColumnIds(next);
      setHiddenColumnsMutation.mutate(
        { viewId: activeViewId, hiddenColumnIds: next },
        {
          onError: () => {
            setHiddenColumnIds(previous);
          },
        },
      );
    },
    [hiddenColumnIds, setHiddenColumnsMutation, activeViewId],
  );

  const handleToggleHidden = useCallback(
    (columnId: string) => {
      const next = hiddenColumnIds.includes(columnId)
        ? hiddenColumnIds.filter((id) => id !== columnId)
        : [...hiddenColumnIds, columnId];
      persistHiddenColumns(next);
    },
    [hiddenColumnIds, persistHiddenColumns],
  );

  const handleHideAll = useCallback(() => {
    const all = columns.map((c) => c.id);
    persistHiddenColumns(all);
  }, [columns, persistHiddenColumns]);

  const handleShowAll = useCallback(() => {
    persistHiddenColumns([]);
  }, [persistHiddenColumns]);

  const handleRemoveFilterRule = useCallback((id: string) => {
    setFilterRules((prev) => {
      const next = prev.filter((r) => r.id !== id);
      if (next.length > 0) {
        const { join: _omit, ...rest } = next[0]!;
        next[0] = rest;
      }
      return next;
    });
    setFilterRulesByName((prev) => {
      const next = prev.filter((r) => r.id !== id);
      if (next.length > 0) {
        const { join: _omit, ...rest } = next[0]!;
        next[0] = rest as (typeof next)[number];
      }
      return next;
    });
  }, []);

  // Step 2: Normalize applied filters to pass to TableGrid/TRPC
  type NormalizedFilter = {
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
  };
  const appliedFilters: NormalizedFilter[] = useMemo(() => {
    if (!columns || columns.length === 0) return [];
    const byId = new Map(columns.map((c) => [c.id, c] as const));
    const out: NormalizedFilter[] = [];
    for (let i = 0; i < (filterRules?.length ?? 0); i++) {
      const r = filterRules[i]!;
      if (!r.columnId) continue;
      const col = byId.get(r.columnId);
      if (!col) continue;
      const join = i === 0 ? undefined : (r.join ?? "and");
      if (col.type === "number") {
        if (r.op === "is empty" || r.op === "is not empty") {
          out.push({
            columnId: r.columnId,
            op: r.op === "is empty" ? "is_empty" : "is_not_empty",
            ...(join ? { join } : {}),
          });
          continue;
        }
        const num = parseFloat(String(r.value ?? "").trim());
        if (!Number.isFinite(num)) continue; // skip invalid numeric input
        if (r.op === "greater than")
          out.push({
            columnId: r.columnId,
            op: "gt",
            value: num,
            ...(join ? { join } : {}),
          });
        else if (r.op === "smaller than")
          out.push({
            columnId: r.columnId,
            op: "lt",
            value: num,
            ...(join ? { join } : {}),
          });
      } else {
        // text
        if (r.op === "is empty" || r.op === "is not empty") {
          out.push({
            columnId: r.columnId,
            op: r.op === "is empty" ? "is_empty" : "is_not_empty",
            ...(join ? { join } : {}),
          });
          continue;
        }
        const val = String(r.value ?? "").trim();
        if (r.op === "contains" && val.length > 0)
          out.push({
            columnId: r.columnId,
            op: "contains",
            value: val,
            ...(join ? { join } : {}),
          });
        else if (r.op === "not contains" && val.length > 0)
          out.push({
            columnId: r.columnId,
            op: "not_contains",
            value: val,
            ...(join ? { join } : {}),
          });
        else if (r.op === "equal to" && val.length > 0)
          out.push({
            columnId: r.columnId,
            op: "eq",
            value: val,
            ...(join ? { join } : {}),
          });
      }
    }
    return out;
  }, [columns, filterRules]);

  // Use only applied filters for highlights and button label
  const activeFilterColumnIds = useMemo(() => {
    return Array.from(new Set(appliedFilters.map((f) => f.columnId)));
  }, [appliedFilters]);

  // Memoize stored config to prevent triggering effect on object reference changes
  const storedConfig = useMemo(() => {
    if (!activeView) return null;
    return activeView.config as unknown as {
      hiddenColumnIds?: string[];
      filters?: Array<{ columnId: string; operator: string; value: string }>;
      sortBy?: Array<{ columnId: string; direction: "asc" | "desc" }>;
    };
  }, [activeView?.id, activeView?.config]);

  // Memoize stringified stored values to use as stable dependencies
  const storedConfigStr = useMemo(() => {
    if (!storedConfig) return "{}";
    return JSON.stringify({
      hidden: storedConfig.hiddenColumnIds ?? [],
      filters: storedConfig.filters ?? [],
      sort: storedConfig.sortBy ?? [],
    });
  }, [storedConfig]);

  // Auto-persist view config when filters, sorts, or hidden columns change
  useEffect(() => {
    if (!activeViewId || isRestoringView || !columns || !storedConfig) return;

    const currentFilters =
      appliedFilters.length > 0
        ? appliedFilters.map((f) => ({
            columnId: f.columnId,
            operator: f.op,
            value: String(f.value ?? ""),
          }))
        : undefined;

    const currentConfigStr = JSON.stringify({
      hidden: hiddenColumnIds,
      filters: currentFilters ?? [],
      sort: sortBy,
    });

    // Only save if config actually changed
    if (storedConfigStr === currentConfigStr) return;

    const timer = setTimeout(() => {
      updateConfigMutation.mutate({
        viewId: activeViewId,
        config: {
          hiddenColumnIds,
          filters: currentFilters,
          sortBy: sortBy.length > 0 ? sortBy : undefined,
        },
      });
    }, 1000);

    return () => clearTimeout(timer);
  }, [
    activeViewId,
    hiddenColumnIds,
    appliedFilters,
    sortBy,
    isRestoringView,
    columns,
    storedConfigStr,
    storedConfig,
    updateConfigMutation,
  ]);
  const activeFilterNames = useMemo(() => {
    if (!columns || columns.length === 0) return [] as string[];
    const byId = new Map(columns.map((c) => [c.id, c.name] as const));
    return activeFilterColumnIds
      .map((id) => byId.get(id))
      .filter((n): n is string => typeof n === "string");
  }, [columns, activeFilterColumnIds]);

  // Filtered/search-aware record count
  const filteredCountQuery = api.row.count.useQuery(
    {
      tableId: tableId ?? "",
      filters: appliedFilters,
      query: debouncedSearch || undefined,
    },
    { enabled: !!tableId },
  );

  const handleGenerateRows = useCallback(async () => {
    const tId = tableId;
    if (!tId || generateBulk.isPending) return;
    const TOTAL = 100_000;
    const CHUNK = 10_000;
    let created = 0;
    try {
      while (created < TOTAL) {
        const remaining = TOTAL - created;
        const size = Math.min(CHUNK, remaining);
        await generateBulk.mutateAsync({ tableId: tId, rowCount: size });
        created += size;
      }
    } catch {
      // handled in onError
    }
  }, [tableId, generateBulk]);

  const handleCloseSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchInput("");
    setDebouncedSearch("");
    setMatchSummary({ totalCells: 0, recordCount: 0 });
    setActiveMatchIndex(-1);
  }, []);

  const handlePreviousMatch = useCallback(() => {
    if (matchSummary.totalCells === 0) return;
    setActiveMatchIndex((prev) => Math.max(0, prev - 1));
  }, [matchSummary.totalCells]);

  const handleNextMatch = useCallback(() => {
    if (matchSummary.totalCells === 0) return;
    setActiveMatchIndex((prev) => {
      // Loop back to first match if at the end
      if (prev >= matchSummary.totalCells - 1) {
        return 0;
      }
      return prev + 1;
    });
  }, [matchSummary.totalCells]);

  const handlePreviousMatchWithLoop = useCallback(() => {
    if (matchSummary.totalCells === 0) return;
    setActiveMatchIndex((prev) => {
      // Loop to last match if at the beginning
      if (prev <= 0) {
        return matchSummary.totalCells - 1;
      }
      return prev - 1;
    });
  }, [matchSummary.totalCells]);

  const handleClearSort = useCallback(() => {
    setSortBy([]);
    setSortByNames([]);
    setSortOpen(false);
    setSortEditorOpen(false);
  }, []);

  const handleSelectColumnForSort = useCallback(
    (columnId: string) => {
      setSearchOpen(false);
      setSortOpen(false);
      setSortEditorOpen(true);
      if (!sortBy.find((s) => s.columnId === columnId)) {
        setSortBy([...sortBy, { columnId, direction: "asc" }]);
        const col = columns.find((c) => c.id === columnId);
        if (col && !sortByNames.find((s) => s.name === col.name)) {
          setSortByNames([
            ...sortByNames,
            { name: col.name, direction: "asc" },
          ]);
        }
      }
    },
    [columns, sortBy, sortByNames],
  );

  const handleUpdateSortDirection = useCallback(
    (columnId: string, direction: "asc" | "desc") => {
      setSortBy((prev) =>
        prev.map((s) => (s.columnId === columnId ? { ...s, direction } : s)),
      );
      const col = columns.find((c) => c.id === columnId);
      if (col) {
        setSortByNames((prev) =>
          prev.map((s) => (s.name === col.name ? { ...s, direction } : s)),
        );
      }
    },
    [columns],
  );

  const handleRemoveSort = useCallback((columnId: string) => {
    setSortBy((prev) => prev.filter((s) => s.columnId !== columnId));
    const col = columns.find((c) => c.id === columnId);
    if (col) {
      setSortByNames((prev) => prev.filter((s) => s.name !== col.name));
    }
  }, []);

  // Sorting no longer affects hidden columns; users control visibility independently.

  const handleAddAnotherSort = useCallback(() => {
    setSortEditorOpen(false);
    setSortOpen(true);
  }, []);

  // Remap name-based sorts to the current table's column IDs whenever table or columns change
  useEffect(() => {
    if (sortByNames.length === 0) return;
    if (!columns || columns.length === 0) return;
    const nameToId = new Map(columns.map((c) => [c.name, c.id] as const));
    const mapped = sortByNames
      .map((s) => {
        const id = nameToId.get(s.name);
        return id ? { columnId: id, direction: s.direction } : null;
      })
      .filter(Boolean) as Array<{
      columnId: string;
      direction: "asc" | "desc";
    }>;
    // Shallow-equality check to avoid loops
    const same =
      mapped.length === sortBy.length &&
      mapped.every(
        (m, i) =>
          m.columnId === sortBy[i]?.columnId &&
          m.direction === sortBy[i]?.direction,
      );
    if (!same) {
      setSortBy(mapped);
    }
  }, [tableId, columns, sortByNames]);

  // Hydrate name-based filters from localStorage per base
  useEffect(() => {
    if (!base?.id) return;
    try {
      const key = `filtersByName:${base.id}`;
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Array<{
        name: string;
        op: string;
        value: string;
      }>;
      if (!Array.isArray(parsed)) return;
      const withIds = parsed.map((r, idx) => ({
        id: `f-${idx}-${r.name}-${r.op}`,
        ...r,
      }));
      setFilterRulesByName((prev) => {
        const same =
          prev.length === withIds.length &&
          prev.every(
            (p, i) =>
              p.name === withIds[i]?.name &&
              p.op === withIds[i]?.op &&
              p.value === withIds[i]?.value,
          );
        return same ? prev : withIds;
      });
    } catch {}
  }, [base?.id]);

  // Persist name-based filters per base
  useEffect(() => {
    if (!base?.id) return;
    try {
      const key = `filtersByName:${base.id}`;
      const lean = filterRulesByName.map(({ name, op, value, join }) => ({
        name,
        op,
        value,
        join,
      }));
      localStorage.setItem(key, JSON.stringify(lean));
    } catch {}
  }, [base?.id, filterRulesByName]);

  // Remap name-based filters to current table's column IDs
  useEffect(() => {
    if (!columns) return;
    const nameToId = new Map(columns.map((c) => [c.name, c.id] as const));
    const mapped = filterRulesByName.map((r) => ({
      id: r.id,
      columnId: nameToId.get(r.name) ?? null,
      op: r.op,
      value: r.value,
      join: r.join,
    }));
    const same =
      mapped.length === filterRules.length &&
      mapped.every((m, i) => {
        const cur = filterRules[i];
        return (
          !!cur &&
          cur.id === m.id &&
          cur.columnId === m.columnId &&
          cur.op === m.op &&
          cur.value === m.value &&
          cur.join === m.join
        );
      });
    if (!same) setFilterRules(mapped);
  }, [columns, filterRulesByName]);

  return (
    <main className="flex h-screen overflow-hidden bg-[#f5f7fb] pl-16">
      <aside className="fixed top-0 left-0 z-30 flex h-screen w-16 flex-col items-center justify-between border-r border-slate-200 bg-white py-4 shadow-sm">
        <div className="space-y-4">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-transparent text-slate-500 transition hover:border-slate-200 hover:bg-slate-50"
            title="Home"
            dangerouslySetInnerHTML={{ __html: HOME_HTML }}
          />
        </div>
        <div className="space-y-3 pb-2">
          <button
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100"
            title="Help"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 fill-current"
              aria-hidden="true"
            >
              <use
                href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Question"
                xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Question"
              />
            </svg>
          </button>
          <button
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100"
            title="Notifications"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
              <use
                href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Bell"
                xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Bell"
              />
            </svg>
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((open) => !open)}
              className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-semibold text-white shadow-sm transition hover:brightness-105"
            >
              <span>{userInitial}</span>
            </button>
            {accountMenuOpen ? (
              <div className="absolute bottom-full left-full z-50 mb-3 ml-3 w-56 rounded-xl border border-slate-200 bg-white py-3 text-sm shadow-lg">
                <div className="px-4 pb-3">
                  <p className="text-base font-semibold text-slate-900">
                    {base?.user?.name ?? "Account"}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {base?.user?.email ?? "unknown"}
                  </p>
                </div>
                <div className="border-t border-slate-100" />
                <button
                  type="button"
                  className="flex w-full items-center justify-between px-4 py-2 text-left text-slate-600 transition hover:bg-slate-50"
                >
                  <span>Account</span>
                  <span className="text-[11px] text-slate-400">
                    Coming soon
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void signOut({ callbackUrl: "/login" })}
                  className="flex w-full items-center justify-between px-4 py-2 text-left text-rose-600 transition hover:bg-rose-50"
                >
                  <span>Log out</span>
                </button>
              </div>
            ) : null}
          </div>
          {/* Bottom border overlay for the bar (kept at root so active tabs can overlap cleanly) */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-slate-200" />
        </div>
      </aside>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <header className="h-[57px] border-b border-slate-200 bg-white pr-8 pl-2">
          <div className="grid h-full grid-cols-[1fr_auto_1fr] items-center gap-8">
            <div className="ml-1 flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-600 text-xs font-semibold text-white">
                {baseInitials}
              </div>
              <button className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <span>{baseName}</span>
                <svg
                  viewBox="0 0 20 20"
                  className="h-4 w-4 text-slate-400"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <path d="M6 8l4 4 4-4" />
                </svg>
              </button>
            </div>
            <nav className="flex items-center gap-6 justify-self-center text-sm font-medium text-slate-500">
              {["Data", "Automations", "Interfaces", "Forms"].map((tab) => (
                <button
                  key={tab}
                  className={`transition ${tab === "Data" ? "text-slate-900" : "text-slate-600 hover:text-slate-700"}`}
                >
                  {tab}
                </button>
              ))}
            </nav>
            <div className="flex items-center gap-3 justify-self-end text-xs text-slate-500">
              {savingStatus === "saving" ? (
                <span className="flex items-center gap-2">
                  <svg
                    viewBox="0 0 16 16"
                    className="h-3.5 w-3.5 animate-spin text-slate-400"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <circle cx="8" cy="8" r="6" className="opacity-25" />
                    <path d="M14 8a6 6 0 0 0-6-6" strokeLinecap="round" />
                  </svg>
                  <span>Saving…</span>
                </span>
              ) : null}
              {savingStatus === "saved" ? (
                <span className="flex items-center gap-2 text-slate-500">
                  <svg
                    viewBox="0 0 16 16"
                    className="h-3.5 w-3.5 text-emerald-500"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <path
                      d="M13.5 6.75a5.5 5.5 0 1 1-2-3.94"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="m6.25 8.5 1.75 1.75 4-4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>All changes saved</span>
                </span>
              ) : null}
              <button
                type="button"
                className="flex items-center justify-center p-0 text-slate-600 transition hover:text-slate-700"
                title="Base history"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  className="h-4 w-4"
                  style={{ shapeRendering: "geometricPrecision" }}
                >
                  <use
                    fill="currentColor"
                    href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#ClockCounterClockwise"
                    xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#ClockCounterClockwise"
                  />
                </svg>
              </button>
              <button
                type="button"
                className="inline-flex h-7 items-center rounded-xl bg-slate-100 px-2.5 text-[13px] font-medium text-slate-700 transition hover:bg-slate-200"
                title="Trial information"
              >
                Trial: 10 days left
              </button>
              <button className="inline-flex h-7 items-center gap-2 rounded-md border border-slate-200 px-3 text-[13px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  className="flex-none"
                  style={{ shapeRendering: "geometricPrecision" }}
                >
                  <use
                    fill="currentColor"
                    href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#SidebarPlay"
                    xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#SidebarPlay"
                  />
                </svg>
                Launch
              </button>
              <button className="h-7 rounded-md bg-rose-600 px-3 text-[13px] font-semibold text-white shadow-sm transition hover:bg-rose-700">
                Share
              </button>
            </div>
          </div>
        </header>

        {/* Top tabs bar (layer 1) */}
        <div className="relative bg-[#eaf7ff]">
          <div className="flex h-8 items-center justify-between pr-6 pl-0">
            <div className="flex min-w-0 items-center gap-2">
              <div className="no-scrollbar relative z-0 flex h-8 min-w-0 overflow-x-auto overflow-y-hidden">
                <nav aria-label="Tables" className="flex flex-none">
                  <div className="flex h-8 text-[13px]">
                    {(base?.tables ?? []).map((t, idx) => {
                      const active = t.id === tableId;
                      const isFirst = idx === 0;
                      const isLast = idx === (base?.tables ?? []).length - 1;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTableId(t.id)}
                          className={`relative flex h-8 items-center rounded-tl-lg rounded-tr-none px-3 font-medium focus:outline-none ${
                            active
                              ? `-mb-px ${!isLast ? "-mr-px" : ""} z-10 bg-white text-slate-900 ${isFirst ? "border-t border-r" : "border-x border-t"} border-slate-200 after:absolute after:right-0 after:bottom-[-1px] after:left-0 after:h-px after:bg-white after:content-['']`
                              : "rounded-tl-none rounded-tr-lg text-slate-700 hover:bg-[#e1f2ff] hover:text-slate-900"
                          }`}
                          title={t.name}
                        >
                          <span className="max-w-[200px] truncate">
                            {t.name}
                          </span>
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            className="ml-1 flex-none"
                            style={{ shapeRendering: "geometricPrecision" }}
                          >
                            <use
                              fill="currentColor"
                              href="/icons/icon_definitions.svg#ChevronDown"
                            />
                          </svg>
                        </button>
                      );
                    })}
                  </div>
                </nav>
              </div>
              {/* Optional tables overflow chevron placeholder */}
              <button
                aria-label="More tables"
                className="flex h-8 items-center justify-center rounded px-2 text-slate-700 hover:bg-white/60"
                type="button"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  className="flex-none"
                  style={{ shapeRendering: "geometricPrecision" }}
                >
                  <use
                    fill="currentColor"
                    href="/icons/icon_definitions.svg#ChevronDown"
                  />
                </svg>
              </button>

              {/* Add or import (moved to layer 1) */}
              <div className="relative z-[60]" ref={addMenuContainerRef}>
                <button
                  type="button"
                  aria-label="Add or import table"
                  className="flex h-8 items-center rounded px-2 text-[13px] text-slate-800 hover:bg-white/60"
                  onClick={() => {
                    setAddMenuOpen((o) => !o);
                    setNewTableOpen(false);
                  }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    className="my-[2px] flex-none"
                    style={{ shapeRendering: "geometricPrecision" }}
                  >
                    <use
                      fill="currentColor"
                      href="/icons/icon_definitions.svg#Plus"
                    />
                  </svg>
                  <span className="ml-2">Add or import</span>
                </button>
                {addMenuOpen ? (
                  <div
                    role="dialog"
                    className="absolute top-full left-0 z-50 mt-1 w-[280px] min-w-[280px] rounded-xl border border-slate-200 bg-white text-sm text-slate-800 shadow-2xl"
                  >
                    <ul role="menu" className="p-3">
                      <li className="mx-1 mt-1 mb-1 text-xs text-slate-400">
                        Add a blank table
                      </li>
                      <li
                        role="menuitem"
                        className="flex w-full cursor-pointer items-center rounded px-2 py-2 hover:bg-slate-50"
                        onClick={() => {
                          const prefix = "Table ";
                          const existing = (base?.tables ?? []).map(
                            (t) => t.name,
                          );
                          let n = existing.length + 1;
                          while (existing.includes(`${prefix}${n}`)) n++;
                          setNewTableName(`${prefix}${n}`);
                          setAddMenuOpen(false);
                          setNewTableOpen(true);
                        }}
                      >
                        <span className="truncate">Start from scratch</span>
                      </li>
                      <li className="mx-1 my-2 h-px bg-slate-200" />
                      <li className="mx-1 mt-1 mb-1 text-xs text-slate-400">
                        Build with Omni
                      </li>
                      <li
                        role="menuitem"
                        className="flex w-full items-center rounded px-2 py-2 text-slate-500"
                      >
                        <span className="truncate">New table</span>
                      </li>
                      <li className="mx-1 my-2 h-px bg-slate-200" />
                      <li className="mx-1 mt-1 mb-1 text-xs text-slate-400">
                        Add from other sources
                      </li>
                      {/* Airtable base */}
                      <li
                        role="menuitem"
                        className="flex w-full items-center rounded px-2 py-2 text-slate-500"
                        aria-label="Airtable base"
                      >
                        <div className="mr-2 flex items-center text-slate-600">
                          <svg
                            width="16"
                            height="13.6"
                            viewBox="0 0 200 170"
                            xmlns="http://www.w3.org/2000/svg"
                            style={{ shapeRendering: "geometricPrecision" }}
                          >
                            <g>
                              <path fill="rgb(255, 186, 5)" d="M90.0389,12.3675 L24.0799,39.6605 C20.4119,41.1785 20.4499,46.3885 24.1409,47.8515 L90.3759,74.1175 C96.1959,76.4255 102.6769,76.4255 108.4959,74.1175 L174.7319,47.8515 C178.4219,46.3885 178.4609,41.1785 174.7919,39.6605 L108.8339,12.3675 C102.8159,9.8775 96.0559,9.8775 90.0389,12.3675" />
                              <path fill="rgb(57, 202, 255)" d="M105.3122,88.4608 L105.3122,154.0768 C105.3122,157.1978 108.4592,159.3348 111.3602,158.1848 L185.1662,129.5368 C186.8512,128.8688 187.9562,127.2408 187.9562,125.4288 L187.9562,59.8128 C187.9562,56.6918 184.8092,54.5548 181.9082,55.7048 L108.1022,84.3528 C106.4182,85.0208 105.3122,86.6488 105.3122,88.4608" />
                              <path fill="rgb(220, 4, 59)" d="M88.0781,91.8464 L66.1741,102.4224 L63.9501,103.4974 L17.7121,125.6524 C14.7811,127.0664 11.0401,124.9304 11.0401,121.6744 L11.0401,60.0884 C11.0401,58.9104 11.6441,57.8934 12.4541,57.1274 C12.7921,56.7884 13.1751,56.5094 13.5731,56.2884 C14.6781,55.6254 16.2541,55.4484 17.5941,55.9784 L87.7101,83.7594 C91.2741,85.1734 91.5541,90.1674 88.0781,91.8464" />
                              <path fill="rgba(0, 0, 0, 0.25)" d="M88.0781,91.8464 L66.1741,102.4224 L12.4541,57.1274 C12.7921,56.7884 13.1751,56.5094 13.5731,56.2884 C14.6781,55.6254 16.2541,55.4484 17.5941,55.9784 L87.7101,83.7594 C91.2741,85.1734 91.5541,90.1674 88.0781,91.8464" />
                            </g>
                          </svg>
                        </div>
                        <span className="flex-auto truncate">
                          <div className="flex items-center justify-between">
                            <span>Airtable base</span>
                            <div className="ml-2 inline-flex items-center flex-none rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                              <svg width="12" height="12" viewBox="0 0 16 16" className="mr-1 flex-none" style={{ shapeRendering: "geometricPrecision" }}>
                                <use fill="currentColor" href="/icons/icon_definitions.svg#AirtablePlusFill" />
                              </svg>
                              Team
                            </div>
                          </div>
                        </span>
                      </li>
                      {/* CSV file */}
                      <li role="menuitem" className="flex w-full items-center rounded px-2 py-2 text-slate-500" aria-label="CSV file">
                        <svg width="16" height="16" viewBox="0 0 16 16" className="mr-2 flex-none" style={{ shapeRendering: "geometricPrecision" }}>
                          <use fill="currentColor" href="/icons/icon_definitions.svg#FileCsv" />
                        </svg>
                        <span className="flex-auto truncate">
                          <div className="flex items-center"><span>CSV file</span></div>
                        </span>
                      </li>
                      {/* Google Calendar */}
                      <li role="menuitem" className="flex w-full items-center rounded px-2 py-2 text-slate-500" aria-label="Google Calendar">
                        <div className="mr-2 flex items-center">
                          <img
                            src="data:image/svg+xml;utf8,%3Csvg width='16' height='16' viewBox='0 0 16 16' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M11.4211 14.5003L14.5 11.4214H11.4211V14.5003Z' fill='%23EA4335'/%3E%3Cpath d='M14.5 4.57861H11.4211V11.4207H14.5V4.57861Z' fill='%23FBBC04'/%3E%3Cpath d='M11.4211 11.4214H4.57895V14.5003H11.4211V11.4214Z' fill='%2334A853'/%3E%3Cpath d='M1.5 11.4214V13.474C1.5 14.0411 1.95928 14.5003 2.52632 14.5003H4.57895V11.4214H1.5Z' fill='%23188038'/%3E%3Cpath d='M14.5 4.57895V2.52632C14.5 1.95928 14.0407 1.5 13.4737 1.5H11.4211V4.57895H14.5Z' fill='%231967D2'/%3E%3Cpath d='M11.4211 1.5H2.52632C1.95928 1.5 1.5 1.95928 1.5 2.52632V11.4211H4.57895V4.57895H11.4211V1.5Z' fill='%234285F4'/%3E%3Cpath d='M5.98241 9.88658C5.72669 9.71381 5.54965 9.46151 5.453 9.12796L6.04656 8.88335C6.10044 9.08862 6.19452 9.2477 6.32879 9.36059C6.46221 9.47349 6.62471 9.52908 6.81458 9.52908C7.00873 9.52908 7.1755 9.47006 7.31491 9.35204C7.45432 9.23401 7.52445 9.08348 7.52445 8.90131C7.52445 8.71487 7.4509 8.56263 7.30379 8.4446C7.15669 8.32658 6.97195 8.26756 6.75129 8.26756H6.40833V7.68H6.71623C6.90609 7.68 7.06603 7.62868 7.19603 7.52605C7.32603 7.42342 7.39103 7.28316 7.39103 7.10441C7.39103 6.94533 7.33287 6.81875 7.21655 6.72381C7.10024 6.62888 6.95314 6.58099 6.77439 6.58099C6.59991 6.58099 6.46136 6.62717 6.35873 6.72039C6.25616 6.81386 6.17905 6.93188 6.13465 7.06335L5.54708 6.81875C5.62491 6.59809 5.76774 6.40309 5.97728 6.2346C6.18682 6.06612 6.45452 5.98145 6.77952 5.98145C7.01985 5.98145 7.23623 6.02763 7.42781 6.12085C7.61938 6.21408 7.76991 6.34322 7.87853 6.50743C7.98715 6.6725 8.04103 6.85723 8.04103 7.0625C8.04103 7.27204 7.99057 7.44908 7.88965 7.59447C7.78873 7.73987 7.66471 7.85105 7.51761 7.92888V7.96395C7.70755 8.04226 7.87255 8.17088 7.99484 8.33598C8.11886 8.50276 8.18129 8.70204 8.18129 8.93467C8.18129 9.1673 8.12228 9.37513 8.00425 9.5573C7.88623 9.73947 7.72287 9.88316 7.5159 9.9875C7.30807 10.0918 7.07458 10.1449 6.81544 10.1449C6.51524 10.1457 6.23813 10.0593 5.98241 9.88658ZM9.6284 6.94105L8.97669 7.4123L8.65083 6.91796L9.81998 6.07467H10.2681V10.0525H9.6284V6.94105Z' fill='%234285F4'/%3E%3C/svg%3E"
                            alt="Google Calendar logo"
                            width={16}
                            height={16}
                          />
                        </div>
                        <span className="flex-auto truncate">
                          <div className="flex items-center justify-between">
                            <span>Google Calendar</span>
                            <div className="ml-2 inline-flex items-center flex-none rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                              <svg width="12" height="12" viewBox="0 0 16 16" className="mr-1 flex-none" style={{ shapeRendering: "geometricPrecision" }}>
                                <use fill="currentColor" href="/icons/icon_definitions.svg#AirtablePlusFill" />
                              </svg>
                              Team
                            </div>
                          </div>
                        </span>
                      </li>
                      {/* Google Sheets */}
                      <li role="menuitem" className="flex w-full items-center rounded px-2 py-2 text-slate-500" aria-label="Google Sheets">
                        <div className="mr-2 flex items-center">
                          <img alt="Google Sheets icon" width={16} height={16} src="data:image/svg+xml;utf8,%3Csvg width='16' height='16' viewBox='0 0 16 16' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M12.333 15H3.66699C3.40178 15 3.14742 14.8946 2.95989 14.7071C2.77235 14.5196 2.66699 14.2652 2.66699 14V2C2.66699 1.73478 2.77235 1.48043 2.95989 1.29289C3.14742 1.10536 3.40178 1 3.66699 1H9.99999L13.333 4.333V14C13.333 14.2652 13.2276 14.5196 13.0401 14.7071C12.8526 14.8946 12.5982 15 12.333 15Z' fill='%2343A047'/%3E%3Cpath d='M13.333 4.333H10V1L13.333 4.333Z' fill='%23C8E6C9'/%3E%3Cpath d='M10 4.3335L13.333 7.6675V4.3335H10Z' fill='%232E7D32'/%3E%3Cpath d='M10.333 7.66699H5V12.333H11V7.66699H10.333ZM5.667 8.33299H7V8.99999H5.667V8.33299ZM5.667 9.66699H7V10.333H5.667V9.66699ZM5.667 11H7V11.667H5.667V11ZM10.333 11.667H7.667V11H10.333V11.667ZM10.333 10.333H7.667V9.66699H10.333V10.333ZM10.333 8.99999H7.667V8.33299H10.333V8.99999Z' fill='%23E8F5E9'/%3E%3C/svg%3E" />
                        </div>
                        <span className="flex-auto truncate"><div className="flex items-center"><span>Google Sheets</span></div></span>
                      </li>
                      {/* Microsoft Excel */}
                      <li role="menuitem" className="flex w-full items-center rounded px-2 py-2 text-slate-500" aria-label="Microsoft Excel">
                        <div className="mr-2 flex items-center">
                          <img alt="Microsoft Excel icon" width={16} height={16} src="data:image/svg+xml;utf8,%3Csvg width='16' height='16' viewBox='0 0 16 16' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Crect x='4.5' y='2.125' width='10.5' height='12.25' rx='0.875' fill='%232FB776'/%3E%3Cpath d='M4.5 11.3125H15V13.5C15 13.9832 14.6082 14.375 14.125 14.375H5.375C4.89175 14.375 4.5 13.9832 4.5 13.5V11.3125Z' fill='url(%23paint0_linear_264_1216)'/%3E%3Crect x='9.75' y='8.25' width='5.25' height='3.0625' fill='%23229C5B'/%3E%3Crect x='9.75' y='5.1875' width='5.25' height='3.0625' fill='%2327AE68'/%3E%3Cpath d='M4.5 3C4.5 2.51675 4.89175 2.125 5.375 2.125H9.75V5.1875H4.5V3Z' fill='%231D854F'/%3E%3Crect x='4.5' y='5.1875' width='5.25' height='3.0625' fill='%23197B43'/%3E%3Crect x='4.5' y='8.25' width='5.25' height='3.0625' fill='%231B5B38'/%3E%3Cpath d='M4.5 6.5C4.5 5.77513 5.08763 5.1875 5.8125 5.1875H8.4375C9.16237 5.1875 9.75 5.77513 9.75 6.5V11.75C9.75 12.4749 9.16237 13.0625 8.4375 13.0625H4.5V6.5Z' fill='black' fill-opacity='0.3'/%3E%3Crect x='1' y='4.3125' width='7.875' height='7.875' rx='0.875' fill='url(%23paint1_linear_264_1216)'/%3E%3Cpath d='M6.6875 10.4375L5.45468 8.20625L6.63338 6.0625H5.67118L4.94351 7.43125L4.22788 6.0625H3.23561L4.42032 8.20625L3.1875 10.4375H4.1497L4.92547 8.9875L5.69523 10.4375H6.6875Z' fill='white'/%3E%3Cdefs%3E%3ClinearGradient id='paint0_linear_264_1216' x1='4.5' y1='12.8437' x2='15' y2='12.8438' gradientUnits='userSpaceOnUse'%3E%3Cstop stop-color='%23163C27'/%3E%3Cstop offset='1' stop-color='%232A6043'/%3E%3C/linearGradient%3E%3ClinearGradient id='paint1_linear_264_1216' x1='1' y1='8.25' x2='8.875' y2='8.25' gradientUnits='userSpaceOnUse'%3E%3Cstop stop-color='%23185A30'/%3E%3Cstop offset='1' stop-color='%23176F3D'/%3E%3C/linearGradient%3E%3C/defs%3E%3C/svg%3E" />
                        </div>
                        <span className="flex-auto truncate"><div className="flex items-center"><span>Microsoft Excel</span></div></span>
                      </li>
                      {/* Salesforce */}
                      <li role="menuitem" className="flex w-full items-center rounded px-2 py-2 text-slate-500" aria-label="Salesforce">
                        <div className="mr-2 flex items-center">
                          <img alt="Salesforce logo" width={16} height={16} src="data:image/svg+xml;utf8,%3Csvg width='16' height='16' viewBox='0 0 16 16' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath fill-rule='evenodd' clip-rule='evenodd' d='M6.6174 3.64849C7.13009 3.1144 7.84436 2.78275 8.63392 2.78275C9.68349 2.78275 10.5995 3.36814 11.0871 4.23718C11.5235 4.04228 11.9961 3.94183 12.4739 3.9424C14.3671 3.9424 15.9017 5.49057 15.9017 7.40066C15.9017 9.31075 14.3671 10.8589 12.4739 10.8589C12.2424 10.8589 12.0167 10.8358 11.7984 10.7918C11.3691 11.5575 10.5503 12.0751 9.61096 12.0751C9.21775 12.0751 8.84575 11.9847 8.51479 11.8227C8.07931 12.8471 7.06488 13.565 5.88279 13.565C4.65183 13.565 3.60244 12.7859 3.19983 11.6935C3.02045 11.7314 2.8376 11.7504 2.65427 11.7504C1.18836 11.7506 7.37231e-06 10.5499 7.37231e-06 9.06866C-0.00109238 8.59925 0.120866 8.13775 0.353723 7.73016C0.586581 7.32258 0.922205 6.98314 1.32714 6.7457C1.15915 6.35861 1.07271 5.94106 1.07322 5.51909C1.07322 3.81544 2.45601 2.43457 4.16175 2.43457C4.63692 2.43402 5.1058 2.54329 5.53177 2.75387C5.95775 2.96444 6.32929 3.27061 6.6174 3.64849Z' fill='%2300A1E0'/%3E%3Cpath fill-rule='evenodd' clip-rule='evenodd' d='M2.30333 8.20671L2.36768 8.0281C2.37794 7.9975 2.40107 8.00758 2.41046 8.01332C2.42838 8.02393 2.44125 8.0335 2.46438 8.04706C2.65394 8.16689 2.82959 8.1681 2.88438 8.1681C3.02629 8.1681 3.11429 8.09297 3.11429 7.99158V7.98637C3.11429 7.87611 2.97864 7.83437 2.82194 7.78637L2.78716 7.77524C2.57203 7.71402 2.34194 7.6255 2.34194 7.35315V7.34758C2.34194 7.08915 2.55046 6.9088 2.8489 6.9088L2.88159 6.90845C3.0569 6.90845 3.22629 6.95941 3.34907 7.03384C3.3602 7.0408 3.37099 7.05367 3.36472 7.07071L3.29864 7.24932C3.28699 7.27976 3.25516 7.25958 3.25516 7.25958C3.12706 7.19283 2.98531 7.15647 2.8409 7.15332C2.71429 7.15332 2.6329 7.22045 2.6329 7.31158V7.31732C2.6329 7.42358 2.77238 7.46897 2.93412 7.52167L2.96194 7.53037C3.17638 7.59819 3.40525 7.69211 3.40525 7.95037V7.95576C3.40525 8.23489 3.20246 8.40828 2.87638 8.40828C2.7162 8.40828 2.56299 8.38358 2.4009 8.2975C2.37029 8.27976 2.34003 8.26445 2.31012 8.24271C2.30699 8.23819 2.29325 8.2328 2.30316 8.20671H2.30333ZM7.07846 8.20671L7.14299 8.0281C7.15238 7.99889 7.17968 8.00967 7.18559 8.01332C7.20333 8.02428 7.21655 8.0335 7.23951 8.04706C7.42942 8.16689 7.60472 8.1681 7.66003 8.1681C7.80142 8.1681 7.8896 8.09297 7.8896 7.99158V7.98637C7.8896 7.87611 7.75412 7.83437 7.59742 7.78637L7.56264 7.77524C7.34716 7.71402 7.11707 7.6255 7.11707 7.35315V7.34758C7.11707 7.08915 7.32577 6.9088 7.6242 6.9088L7.65672 6.90845C7.83203 6.90845 8.00159 6.95941 8.12455 7.03384C8.13533 7.0408 8.14629 7.05367 8.1402 7.07071C8.13412 7.08654 8.07985 7.23263 8.07412 7.24932C8.06212 7.27976 8.03064 7.25958 8.03064 7.25958C7.90249 7.19281 7.76067 7.15645 7.6162 7.15332C7.48959 7.15332 7.4082 7.22045 7.4082 7.31158V7.31732C7.4082 7.42358 7.54751 7.46897 7.70942 7.52167L7.73725 7.53037C7.95168 7.59819 8.18038 7.69211 8.18038 7.95037V7.95576C8.18038 8.23489 7.97777 8.40828 7.65168 8.40828C7.49133 8.40828 7.33812 8.38358 7.1762 8.2975C7.14559 8.27976 7.11533 8.26445 7.08525 8.24271C7.08212 8.23819 7.06838 8.2328 7.07846 8.20671ZM10.6106 7.36689C10.6374 7.45663 10.6506 7.55524 10.6506 7.65941C10.6506 7.76376 10.6374 7.86202 10.6106 7.95176C10.5861 8.03829 10.5441 8.11886 10.4872 8.18845C10.4301 8.25604 10.3585 8.3099 10.2778 8.34602C10.1943 8.38428 10.0962 8.40341 9.98594 8.40341C9.87568 8.40341 9.77725 8.38428 9.69412 8.34602C9.61336 8.3099 9.54179 8.25604 9.48472 8.18845C9.42782 8.11886 9.38574 8.03837 9.36107 7.95193C9.33373 7.85686 9.32026 7.75833 9.32107 7.65941C9.32107 7.55506 9.33446 7.45663 9.36107 7.36689C9.38786 7.27645 9.42942 7.1968 9.48455 7.13037C9.54176 7.0625 9.61334 7.0082 9.69412 6.97141 9.77742 6.93245 9.87533 6.9128 9.98594 6.9128C10.0966 6.9128 10.1945 6.93245 10.2778 6.97141C10.3609 7.01019 10.4315 7.06358 10.4872 7.13037C10.5425 7.1968 10.5842 7.27645 10.6106 7.36689Z'/%3E%3C/svg%3E" />
                        </div>
                        <span className="flex-auto truncate"><div className="flex items-center justify-between"><span>Salesforce</span><div className="ml-2 inline-flex items-center flex-none rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700"><svg width="12" height="12" viewBox="0 0 16 16" className="mr-1 flex-none" style={{ shapeRendering: "geometricPrecision" }}><use fill="currentColor" href="/icons/icon_definitions.svg#AirtablePlusFill" /></svg>Business</div></div></span>
                      </li>
                      {/* Smartsheet */}
                      <li role="menuitem" className="flex w-full items-center rounded px-2 py-2 text-slate-500" aria-label="Smartsheet">
                        <div className="mr-2 flex items-center">
                          <img alt="Smartsheet icon" width={16} height={16} src="data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220' version='1.0' viewBox='0 0 165 165'%3E%3Cpath d='M19 76.7c0 40.1-.5 75.7-1 79.3-.5 3.5-.7 6.6-.5 6.9 1 .9 26.5-5 39-9 21.4-6.8 43.7-17.7 55.5-27 2.7-2.1 5.3-3.9 5.7-3.9.4 0 2.4 3 4.3 6.8 4.5 8.6 11.9 16.5 15.1 16 5.4-.7 5.4-1 5.6-68.8l.3-62.5-2.6 3c-4 4.7-18.5 26.9-25.4 39-7.2 12.5-24.9 48.3-30.9 62.5-2.3 5.4-4.2 8.8-4.5 8-.3-.8-2-5.6-3.7-10.5C67 90.6 52.8 69 44.8 69c-3 0-.5-3.5 4.6-6.5 4.8-2.8 9.4-3.2 13.5-1.1 3.7 2 10.2 9.2 13.6 15.2 1.6 2.7 3.7 6.4 4.8 8.2l2 3.4 6.6-12.9c10.8-20.9 25.3-41.1 42.6-59.3 4.4-4.7 8.7-9.3 9.4-10.3 1.3-1.6-1.8-1.7-60.8-1.7H19v72.7z'/%3E%3C/svg%3E" />
                        </div>
                        <span className="flex-auto truncate"><div className="flex items-center"><span>Smartsheet</span></div></span>
                      </li>
                      {/* 26 more sources... */}
                      <li role="menuitem" className="flex w-full items-center rounded px-2 py-2 text-slate-500" aria-label="26 more sources...">
                        <svg width="16" height="16" viewBox="0 0 16 16" className="mr-2 flex-none" style={{ shapeRendering: "geometricPrecision" }}>
                          <use fill="currentColor" href="/icons/icon_definitions.svg#BookOpen" />
                        </svg>
                        <span className="flex-auto truncate">
                          <div className="flex items-center">
                            <span>26 more sources...</span>
                            <div className="ml-auto flex items-center">
                              <svg width="16" height="16" viewBox="0 0 16 16" className="flex-none" style={{ shapeRendering: "geometricPrecision" }}>
                                <use fill="currentColor" href="/icons/icon_definitions.svg#ChevronRight" />
                              </svg>
                            </div>
                          </div>
                        </span>
                      </li>
                    </ul>
                  </div>
                ) : null}
                {newTableOpen ? (
                  <div className="absolute top-full left-0 z-50 mt-2 w-[300px] rounded-xl border border-slate-200 bg-white text-sm text-slate-800 shadow-2xl">
                    <div className="p-4">
                      <div className="flex justify-center">
                        <input
                          aria-label="Table name editor"
                          type="text"
                          maxLength={255}
                          value={newTableName}
                          onChange={(e) => setNewTableName(e.target.value)}
                          className="w-full rounded-2xl border-2 border-blue-500 px-3 py-2 text-base focus:outline-none"
                        />
                      </div>
                      <div className="mt-2 mb-2 flex items-center justify-between">
                        <h5 className="text-xs text-slate-500">
                          What should each record be called?
                        </h5>
                        <button
                          className="text-slate-400"
                          aria-label="Learn more"
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            className="flex-none"
                            style={{ shapeRendering: "geometricPrecision" }}
                          >
                            <use
                              fill="currentColor"
                              href="/icons/icon_definitions.svg#Question"
                            />
                          </svg>
                        </button>
                      </div>
                      <div className="relative mb-2">
                        <div className="flex items-center justify-between rounded-2xl border border-slate-200 px-3 py-2 text-[13px] text-slate-500">
                          <div>Record</div>
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            className="flex-none"
                            style={{ shapeRendering: "geometricPrecision" }}
                          >
                            <use
                              fill="currentColor"
                              href="/icons/icon_definitions.svg#ChevronDown"
                            />
                          </svg>
                        </div>
                      </div>
                      <div className="mb-3 flex text-[12px] text-slate-500">
                        <div className="w-20">Examples:</div>
                        <div className="flex flex-wrap gap-4">
                          <div className="flex items-center">
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 16 16"
                              className="mr-1 flex-none"
                              style={{ shapeRendering: "geometricPrecision" }}
                            >
                              <use
                                fill="currentColor"
                                href="/icons/icon_definitions.svg#Plus"
                              />
                            </svg>
                            Add record
                          </div>
                          <div className="flex items-center">
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 16 16"
                              className="mr-1 flex-none"
                              style={{ shapeRendering: "geometricPrecision" }}
                            >
                              <use
                                fill="currentColor"
                                href="/icons/icon_definitions.svg#EnvelopeSimple"
                              />
                            </svg>
                            Send records
                          </div>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          className="rounded-2xl px-3 py-1.5 text-[13px] text-slate-600 hover:bg-slate-100"
                          onClick={() => {
                            setNewTableOpen(false);
                            setNewTableName("");
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={
                            createTable.isPending ||
                            !newTableName.trim() ||
                            !base?.id
                          }
                          onClick={async () => {
                            const name = newTableName.trim();
                            if (!name || !base?.id) return;
                            try {
                              const created = await createTable.mutateAsync({
                                baseId: base.id,
                                name,
                              });
                              setNewTableOpen(false);
                              setAddMenuOpen(false);
                              setNewTableName("");
                              setSelectedTableId(created.id);
                              await utils.base.getById.invalidate({
                                id: base.id,
                              });
                              await utils.table.getRowCount.invalidate({
                                tableId: created.id,
                              });
                            } catch (e) {
                              console.error(e);
                            }
                          }}
                          className="rounded-2xl bg-blue-600 px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
            <button className="flex h-8 items-center gap-1 rounded px-2 text-[13px] text-slate-700 hover:bg-white/60">
              <span>Tools</span>
              <svg
                viewBox="0 0 20 20"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path d="M6 8l4 4 4-4" />
              </svg>
            </button>
          </div>
        </div>

        {/* Second controls bar (layer 2) */}
        <div
          ref={viewBarRef}
          className="relative border-b border-slate-200 bg-white"
        >
          <div className="flex h-12 items-center justify-between pr-6 pl-5 text-[13px] text-slate-600">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onMouseEnter={() => {
                  if (viewSidebarHoverTimerRef.current) {
                    clearTimeout(viewSidebarHoverTimerRef.current);
                    viewSidebarHoverTimerRef.current = null;
                  }
                  if (!viewSidebarVisible) {
                    const rect = viewBarRef.current?.getBoundingClientRect();
                    if (rect) {
                      setViewSidebarTop(rect.bottom + window.scrollY);
                      setViewSidebarLeft(rect.left + window.scrollX);
                    }
                  }
                  setViewSidebarButtonHover(true);
                }}
                onMouseLeave={() => {
                  if (viewSidebarHoverTimerRef.current) {
                    clearTimeout(viewSidebarHoverTimerRef.current);
                  }
                  viewSidebarHoverTimerRef.current = setTimeout(() => {
                    setViewSidebarButtonHover(false);
                    viewSidebarHoverTimerRef.current = null;
                  }, 150);
                }}
                onClick={() => {
                  if (!viewSidebarPinned) {
                    const rect = viewBarRef.current?.getBoundingClientRect();
                    if (rect) {
                      setViewSidebarTop(rect.bottom + window.scrollY);
                      setViewSidebarLeft(rect.left + window.scrollX);
                    }
                  }
                  setViewSidebarPinned((p) => !p);
                }}
                className="flex items-center gap-2 rounded-sm px-1 py-0.5 transition hover:bg-slate-100"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  className="icon flex-none"
                  style={{ shapeRendering: "geometricPrecision" }}
                >
                  <use
                    fill="currentColor"
                    href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#List"
                    xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#List"
                  />
                </svg>
              </button>
              <button className="flex items-center gap-1 rounded-lg px-1 py-0.5 transition hover:bg-slate-100">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  className="icon flex-none"
                  style={{ shapeRendering: "geometricPrecision" }}
                >
                  <use
                    fill="rgb(22, 110, 225)"
                    href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#GridFeature"
                    xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#GridFeature"
                  />
                </svg>
                <span>Grid view</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {[
                {
                  label: "Hide fields",
                  icon: (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      className="flex-none"
                      style={{ shapeRendering: "geometricPrecision" }}
                    >
                      <use
                        fill="currentColor"
                        href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#EyeSlash"
                        xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#EyeSlash"
                      />
                    </svg>
                  ),
                },
                {
                  label: "Filter",
                  icon: (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      className="flex-none"
                      style={{ shapeRendering: "geometricPrecision" }}
                    >
                      <use
                        fill="currentColor"
                        href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#FunnelSimple"
                        xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#FunnelSimple"
                      />
                    </svg>
                  ),
                },
                {
                  label: "Group",
                  icon: (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      className="flex-none"
                      style={{ shapeRendering: "geometricPrecision" }}
                    >
                      <use
                        fill="currentColor"
                        href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Group"
                        xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Group"
                      />
                    </svg>
                  ),
                },
                {
                  label: "Sort",
                  icon: (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      className="flex-none"
                      style={{ shapeRendering: "geometricPrecision" }}
                    >
                      <use
                        fill="currentColor"
                        href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#ArrowsDownUp"
                        xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#ArrowsDownUp"
                      />
                    </svg>
                  ),
                },
                {
                  label: "Color",
                  icon: (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      className="flex-none"
                      style={{ shapeRendering: "geometricPrecision" }}
                    >
                      <use
                        fill="currentColor"
                        href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#PaintBucket"
                        xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#PaintBucket"
                      />
                    </svg>
                  ),
                },
                {
                  label: "",
                  icon: (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      className="flex-none"
                      style={{ shapeRendering: "geometricPrecision" }}
                    >
                      <use
                        fill="currentColor"
                        href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#RowHeightSmall"
                      />
                    </svg>
                  ),
                },
                {
                  label: "Share and sync",
                  icon: (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      className="flex-none"
                      style={{ shapeRendering: "geometricPrecision" }}
                    >
                      <use
                        fill="currentColor"
                        href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#ArrowSquareOut"
                        xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#ArrowSquareOut"
                      />
                    </svg>
                  ),
                },
              ].map((action, idx) => {
                if (action.label === "Filter") {
                  const addDefaultRule = () => {
                    const first = columns[0];
                    const newId = `f-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
                    const defaultOp =
                      first?.type === "number" ? "greater than" : "contains";
                    setFilterRules((prev) => [
                      ...prev,
                      {
                        id: newId,
                        columnId: first?.id ?? null,
                        op: defaultOp,
                        value: "",
                      },
                    ]);
                    setFilterRulesByName((prev) => [
                      ...prev,
                      {
                        id: newId,
                        name: first?.name ?? "",
                        op: defaultOp,
                        value: "",
                      },
                    ]);
                  };
                  return (
                    <div
                      key={`${action.label || "icon"}-${idx}`}
                      className="relative"
                      ref={filterContainerRef}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSortOpen(false);
                          setSortEditorOpen(false);
                          setHideOpen(false);
                          setSearchOpen(false);
                          setFilterOpen((o) => !o);
                          if (!filterOpen && filterRules.length === 0)
                            addDefaultRule();
                        }}
                        className={`flex items-center gap-2 rounded-sm px-1 py-0.5 transition ${
                          activeFilterNames.length > 0
                            ? "bg-[#d0f5d1]"
                            : "hover:bg-slate-100"
                        }`}
                      >
                        {action.icon}
                        <span>
                          {activeFilterNames.length > 0
                            ? `Filtered by ${activeFilterNames.slice(0, 2).join(", ")}`
                            : "Filter"}
                        </span>
                      </button>
                      {filterOpen ? (
                        <div className="absolute top-full right-0 z-30 mt-2 w-[600px] rounded-md border border-slate-200 bg-white text-sm text-slate-700 shadow-2xl">
                          <div className="px-4 pt-2 pb-2 text-[13px] text-slate-500">
                            In this view, show records
                          </div>
                          <div className="px-4 pt-2 pb-3">
                            <div className="space-y-2">
                              {filterRules.map((rule, idx) => {
                                const col =
                                  columns.find((c) => c.id === rule.columnId) ??
                                  null;
                                const isNumber = col?.type === "number";
                                const ops = isNumber
                                  ? ["greater than", "smaller than"]
                                  : [
                                      "is not empty",
                                      "is empty",
                                      "contains",
                                      "not contains",
                                      "equal to",
                                    ];
                                const noValue =
                                  rule.op === "is empty" ||
                                  rule.op === "is not empty";
                                return (
                                  <div
                                    key={rule.id}
                                    className="flex items-center"
                                  >
                                    <div
                                      className="mr-2 flex items-center px-0 text-[12px] text-slate-700"
                                      style={{ width: "52px", height: "28px" }}
                                    >
                                      {idx === 0 ? (
                                        <div className="w-full pl-2">Where</div>
                                      ) : (
                                        <div className="relative w-full">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setFilterFieldMenuOpen(null);
                                              setFilterOpMenuOpen(null);
                                              setFilterJoinMenuOpen((open) =>
                                                open === rule.id
                                                  ? null
                                                  : rule.id,
                                              );
                                            }}
                                            className="relative flex h-[28px] w-full items-center overflow-hidden rounded-sm border border-slate-300 bg-white pr-4 pl-2 text-[12px] text-slate-700 transition hover:bg-slate-50"
                                            style={{ height: "28px" }}
                                          >
                                            <span className="truncate text-left">
                                              {(
                                                rule.join ?? "and"
                                              ).toLowerCase()}
                                            </span>
                                            <svg
                                              width="12"
                                              height="12"
                                              viewBox="0 0 16 16"
                                              className="absolute top-1/2 right-1 flex-none shrink-0 -translate-y-1/2"
                                              style={{
                                                shapeRendering:
                                                  "geometricPrecision",
                                              }}
                                            >
                                              <use
                                                fill="currentColor"
                                                href="/icons/icon_definitions.svg#ChevronDown"
                                              />
                                            </svg>
                                          </button>
                                          {filterJoinMenuOpen === rule.id ? (
                                            <div className="absolute top-full left-0 z-40 mt-1 w-full rounded-sm border border-slate-200 bg-white py-1 text-sm text-slate-700 shadow-2xl">
                                              {["and", "or"].map((joinOpt) => (
                                                <button
                                                  key={joinOpt}
                                                  type="button"
                                                  onClick={() => {
                                                    setFilterRules((prev) =>
                                                      prev.map((r) =>
                                                        r.id === rule.id
                                                          ? {
                                                              ...r,
                                                              join: joinOpt as
                                                                | "and"
                                                                | "or",
                                                            }
                                                          : r,
                                                      ),
                                                    );
                                                    setFilterRulesByName(
                                                      (prev) =>
                                                        prev.map((r) =>
                                                          r.id === rule.id
                                                            ? {
                                                                ...r,
                                                                join: joinOpt as
                                                                  | "and"
                                                                  | "or",
                                                              }
                                                            : r,
                                                        ),
                                                    );
                                                    setFilterJoinMenuOpen(null);
                                                  }}
                                                  className="flex w-full items-center px-3 py-1.5 text-left hover:bg-slate-50"
                                                >
                                                  {joinOpt}
                                                </button>
                                              ))}
                                            </div>
                                          ) : null}
                                        </div>
                                      )}
                                    </div>
                                    <div
                                      className="flex flex-auto items-center pr-0"
                                      style={{ height: "28px" }}
                                    >
                                      <div className="content-box flex items-stretch rounded-md border border-slate-300">
                                        {/* Field segment */}
                                        <div
                                          className="flex items-stretch border-r border-slate-300"
                                          style={{
                                            width: "220px",
                                            height: "28px",
                                          }}
                                        >
                                          <div className="relative flex w-full items-center">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setFilterOpMenuOpen(null);
                                                setFilterFieldMenuOpen(
                                                  (open) =>
                                                    open === rule.id
                                                      ? null
                                                      : rule.id,
                                                );
                                                setFilterFieldSearch("");
                                              }}
                                              className="flex w-full items-center justify-between px-2 text-left text-[12px] text-slate-700"
                                            >
                                              <span className="truncate">
                                                {col?.name ?? "Select field"}
                                              </span>
                                              <svg
                                                width="16"
                                                height="16"
                                                viewBox="0 0 16 16"
                                                className="ml-1 flex-none"
                                                style={{
                                                  shapeRendering:
                                                    "geometricPrecision",
                                                }}
                                              >
                                                <use
                                                  fill="currentColor"
                                                  href="/icons/icon_definitions.svg#ChevronDown"
                                                />
                                              </svg>
                                            </button>
                                            {filterFieldMenuOpen === rule.id ? (
                                              <div className="absolute top-full left-0 z-40 mt-2 max-h-60 w-[280px] overflow-auto overscroll-contain rounded-lg border border-slate-200 bg-white text-sm text-slate-700 shadow-2xl">
                                                <div className="px-4 py-2">
                                                  <div className="flex items-center gap-2 text-[13px] text-slate-400">
                                                    <svg
                                                      width="16"
                                                      height="16"
                                                      viewBox="0 0 16 16"
                                                      className="flex-none text-blue-600"
                                                      style={{
                                                        shapeRendering:
                                                          "geometricPrecision",
                                                      }}
                                                    >
                                                      <use
                                                        fill="currentColor"
                                                        href="/icons/icon_definitions.svg#MagnifyingGlass"
                                                      />
                                                    </svg>
                                                    <input
                                                      type="text"
                                                      value={filterFieldSearch}
                                                      onChange={(e) =>
                                                        setFilterFieldSearch(
                                                          e.target.value,
                                                        )
                                                      }
                                                      placeholder="Find a field"
                                                      className="w-full bg-transparent placeholder-slate-400 outline-none"
                                                    />
                                                  </div>
                                                </div>
                                                <div className="space-y-0.5 py-1">
                                                  {columns
                                                    .filter((c) =>
                                                      c.name
                                                        .toLowerCase()
                                                        .includes(
                                                          filterFieldSearch
                                                            .trim()
                                                            .toLowerCase(),
                                                        ),
                                                    )
                                                    .map((c) => (
                                                      <button
                                                        key={c.id}
                                                        type="button"
                                                        onClick={() => {
                                                          setFilterRules(
                                                            (prev) =>
                                                              prev.map((r) =>
                                                                r.id === rule.id
                                                                  ? {
                                                                      ...r,
                                                                      columnId:
                                                                        c.id,
                                                                      op:
                                                                        c.type ===
                                                                        "number"
                                                                          ? "greater than"
                                                                          : "contains",
                                                                    }
                                                                  : r,
                                                              ),
                                                          );
                                                          setFilterRulesByName(
                                                            (prev) =>
                                                              prev.map((r) =>
                                                                r.id === rule.id
                                                                  ? {
                                                                      ...r,
                                                                      name: c.name,
                                                                      op:
                                                                        c.type ===
                                                                        "number"
                                                                          ? "greater than"
                                                                          : "contains",
                                                                    }
                                                                  : r,
                                                              ),
                                                          );
                                                          setFilterFieldMenuOpen(
                                                            null,
                                                          );
                                                        }}
                                                        className="flex w-full items-center gap-3 px-4 py-2 text-left text-[13px] text-slate-700 transition hover:bg-slate-50"
                                                      >
                                                        <svg
                                                          width="16"
                                                          height="16"
                                                          viewBox="0 0 16 16"
                                                          className="icon flex-none"
                                                          style={{
                                                            shapeRendering:
                                                              "geometricPrecision",
                                                          }}
                                                        >
                                                          <use
                                                            fill="currentColor"
                                                            href={
                                                              c.type ===
                                                              "number"
                                                                ? "/icons/icon_definitions.svg#HashStraight"
                                                                : "/icons/icon_definitions.svg#TextAlt"
                                                            }
                                                          />
                                                        </svg>
                                                        <span>{c.name}</span>
                                                      </button>
                                                    ))}
                                                </div>
                                              </div>
                                            ) : null}
                                          </div>
                                        </div>
                                        {/* Operator segment */}
                                        <div
                                          className="flex shrink-0 items-stretch border-r border-slate-300"
                                          style={{
                                            width: "120px",
                                            minWidth: "120px",
                                            maxWidth: "120px",
                                            height: "28px",
                                          }}
                                        >
                                          <div className="relative flex w-full items-center">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setFilterFieldMenuOpen(null);
                                                setFilterOpMenuOpen((open) =>
                                                  open === rule.id
                                                    ? null
                                                    : rule.id,
                                                );
                                              }}
                                              className="flex w-full min-w-0 items-center justify-between px-2 text-left text-[12px] text-slate-700"
                                            >
                                              <span className="truncate">
                                                {rule.op}
                                              </span>
                                              <svg
                                                width="16"
                                                height="16"
                                                viewBox="0 0 16 16"
                                                className="ml-1 flex-none"
                                                style={{
                                                  shapeRendering:
                                                    "geometricPrecision",
                                                }}
                                              >
                                                <use
                                                  fill="currentColor"
                                                  href="/icons/icon_definitions.svg#ChevronDown"
                                                />
                                              </svg>
                                            </button>
                                            {filterOpMenuOpen === rule.id ? (
                                              <div className="absolute top-full left-0 z-40 mt-2 max-h-60 w-[200px] overflow-auto overscroll-contain rounded-lg border border-slate-200 bg-white text-sm text-slate-700 shadow-2xl">
                                                <div className="py-1">
                                                  {ops.map((o) => (
                                                    <button
                                                      key={o}
                                                      type="button"
                                                      onClick={() => {
                                                        setFilterRules((prev) =>
                                                          prev.map((r) =>
                                                            r.id === rule.id
                                                              ? { ...r, op: o }
                                                              : r,
                                                          ),
                                                        );
                                                        setFilterRulesByName(
                                                          (prev) =>
                                                            prev.map((r) =>
                                                              r.id === rule.id
                                                                ? {
                                                                    ...r,
                                                                    op: o,
                                                                  }
                                                                : r,
                                                            ),
                                                        );
                                                        setFilterOpMenuOpen(
                                                          null,
                                                        );
                                                      }}
                                                      className="flex w-full items-center px-4 py-2 text-left hover:bg-slate-50"
                                                    >
                                                      {o}
                                                    </button>
                                                  ))}
                                                </div>
                                              </div>
                                            ) : null}
                                          </div>
                                        </div>
                                        {/* Value segment */}
                                        <div
                                          className="flex flex-auto items-stretch overflow-hidden border-r border-slate-300"
                                          style={{ height: "28px" }}
                                        >
                                          <input
                                            type="text"
                                            placeholder="Enter a value"
                                            value={rule.value}
                                            onChange={(e) => {
                                              const v = e.target.value;
                                              setFilterRules((prev) =>
                                                prev.map((r) =>
                                                  r.id === rule.id
                                                    ? { ...r, value: v }
                                                    : r,
                                                ),
                                              );
                                              setFilterRulesByName((prev) =>
                                                prev.map((r) =>
                                                  r.id === rule.id
                                                    ? { ...r, value: v }
                                                    : r,
                                                ),
                                              );
                                            }}
                                            disabled={noValue}
                                            className="w-full px-2 text-[12px] placeholder-slate-400 outline-none disabled:text-slate-400 disabled:opacity-80"
                                          />
                                        </div>
                                        {/* Trash segment */}
                                        <div
                                          className="flex items-stretch border-r border-slate-300"
                                          style={{
                                            width: "28px",
                                            height: "28px",
                                          }}
                                        >
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleRemoveFilterRule(rule.id)
                                            }
                                            className="flex h-full w-full items-center justify-center p-1 text-slate-500 transition hover:bg-slate-50"
                                          >
                                            <svg
                                              width="16"
                                              height="16"
                                              viewBox="0 0 16 16"
                                              className="flex-none"
                                              style={{
                                                shapeRendering:
                                                  "geometricPrecision",
                                              }}
                                            >
                                              <use
                                                fill="currentColor"
                                                href="/icons/icon_definitions.svg#Trash"
                                              />
                                            </svg>
                                          </button>
                                        </div>
                                        {/* Drag handle segment */}
                                        <div
                                          className="flex items-stretch"
                                          style={{
                                            width: "28px",
                                            height: "28px",
                                          }}
                                        >
                                          <div
                                            role="button"
                                            tabIndex={0}
                                            aria-roledescription="sortable"
                                            aria-disabled={false}
                                            className="flex h-full w-full items-center justify-center p-1 text-slate-500 transition hover:bg-slate-50"
                                          >
                                            <svg
                                              width="16"
                                              height="16"
                                              viewBox="0 0 16 16"
                                              className="flex-none"
                                              style={{
                                                shapeRendering:
                                                  "geometricPrecision",
                                              }}
                                            >
                                              <use
                                                fill="currentColor"
                                                href="/icons/icon_definitions.svg#DotsSixVertical"
                                              />
                                            </svg>
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                          <div className="flex items-center justify-between px-4 pb-3">
                            <div className="flex items-center gap-6 text-[13px]">
                              <button
                                type="button"
                                onClick={() => {
                                  const newId = `f-${Date.now().toString(36)}`;
                                  const defaultOp =
                                    columns[0]?.type === "number"
                                      ? "greater than"
                                      : "contains";
                                  setFilterRules((prev) => [
                                    ...prev,
                                    {
                                      id: newId,
                                      columnId: columns[0]?.id ?? null,
                                      op: defaultOp,
                                      value: "",
                                      join: prev.length > 0 ? "and" : undefined,
                                    },
                                  ]);
                                  setFilterRulesByName((prev) => [
                                    ...prev,
                                    {
                                      id: newId,
                                      name: columns[0]?.name ?? "",
                                      op: defaultOp,
                                      value: "",
                                      join: prev.length > 0 ? "and" : undefined,
                                    },
                                  ]);
                                }}
                                className="flex items-center text-blue-600 transition hover:text-blue-700"
                              >
                                <svg
                                  width="12"
                                  height="12"
                                  viewBox="0 0 16 16"
                                  className="mr-2"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                >
                                  <path
                                    d="M8 3v10M3 8h10"
                                    strokeLinecap="round"
                                  />
                                </svg>
                                Add condition
                              </button>
                              <button
                                type="button"
                                className="flex items-center text-slate-600 transition hover:text-slate-700"
                              >
                                <svg
                                  width="12"
                                  height="12"
                                  viewBox="0 0 16 16"
                                  className="mr-2"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                >
                                  <path
                                    d="M8 3v10M3 8h10"
                                    strokeLinecap="round"
                                  />
                                </svg>
                                Add condition group
                              </button>
                              <a
                                href="https://support.airtable.com/docs/advanced-filtering-using-conditions"
                                target="_blank"
                                rel="noreferrer"
                                className="ml-2 text-slate-400 hover:text-slate-500"
                              >
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 16 16"
                                  className="flex-none"
                                  style={{
                                    shapeRendering: "geometricPrecision",
                                  }}
                                >
                                  <use
                                    fill="currentColor"
                                    href="/icons/icon_definitions.svg#Question"
                                  />
                                </svg>
                              </a>
                            </div>
                            <div />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                }
                if (action.label === "Sort") {
                  return (
                    <div
                      key={`${action.label || "icon"}-${idx}`}
                      className="relative"
                      ref={sortContainerRef}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          if (sortBy.length > 0) {
                            setSortOpen(false);
                            setSortEditorOpen((open) => !open);
                          } else {
                            setSortEditorOpen(false);
                            setSortOpen((open) => !open);
                          }
                        }}
                        className={`flex items-center gap-2 rounded-sm px-1 py-0.5 transition hover:bg-slate-100 ${
                          sortOpen || sortEditorOpen || sortBy.length > 0
                            ? "bg-[#FFE0CC]"
                            : ""
                        }`}
                      >
                        {action.icon}
                        <span>
                          {sortBy.length > 0
                            ? `Sorted by ${sortBy.length} field${sortBy.length > 1 ? "s" : ""}`
                            : action.label}
                        </span>
                      </button>
                      {sortOpen ? (
                        <div className="absolute top-full right-0 z-20 mt-2 w-80 rounded-sm border border-slate-200 bg-white text-sm text-slate-700 shadow-2xl">
                          <div className="flex items-center justify-between px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="text-[13px] font-semibold text-slate-800">
                                Sort by
                              </span>
                              <button
                                type="button"
                                aria-label="Learn more about sorting"
                                className="flex items-center text-slate-400 transition hover:text-slate-600"
                                onClick={() =>
                                  window.open(
                                    "https://support.airtable.com/docs/sort-records",
                                    "_blank",
                                  )
                                }
                              >
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 16 16"
                                  className="flex-none"
                                  style={{
                                    shapeRendering: "geometricPrecision",
                                  }}
                                >
                                  <use
                                    fill="currentColor"
                                    href="/icons/icon_definitions.svg#Question"
                                  />
                                </svg>
                              </button>
                            </div>
                            <div />
                          </div>
                          <div className="mx-4 h-px bg-slate-200" />
                          <div className="flex items-center px-4 py-2">
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 16 16"
                              className="flex-none text-slate-400"
                              style={{ shapeRendering: "geometricPrecision" }}
                            >
                              <use
                                fill="currentColor"
                                href="/icons/icon_definitions.svg#MagnifyingGlass"
                              />
                            </svg>
                            <input
                              type="text"
                              value={sortChooserSearch}
                              onChange={(e) =>
                                setSortChooserSearch(e.target.value)
                              }
                              placeholder="Find a field"
                              className="ml-2 w-full bg-transparent text-[13px] placeholder-slate-400 outline-none"
                            />
                          </div>
                          <div
                            className="overflow-auto overscroll-contain"
                            style={{
                              minHeight: 100,
                              maxHeight: "calc(-380px + 100vh)",
                            }}
                          >
                            <div className="px-3 py-1">
                              {columns
                                .filter(
                                  (col) =>
                                    !sortBy.find((s) => s.columnId === col.id),
                                )
                                .filter((col) =>
                                  col.name
                                    .toLowerCase()
                                    .includes(
                                      sortChooserSearch.trim().toLowerCase(),
                                    ),
                                )
                                .map((column) => (
                                  <button
                                    key={column.id}
                                    type="button"
                                    onClick={() =>
                                      handleSelectColumnForSort(column.id)
                                    }
                                    className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-[13px] text-slate-700 transition hover:bg-slate-100 focus:bg-slate-100"
                                  >
                                    <svg
                                      width="16"
                                      height="16"
                                      viewBox="0 0 16 16"
                                      className="flex-none text-slate-600"
                                      style={{
                                        shapeRendering: "geometricPrecision",
                                      }}
                                    >
                                      <use
                                        fill="currentColor"
                                        href={
                                          column.type === "number"
                                            ? "/icons/icon_definitions.svg#HashStraight"
                                            : "/icons/icon_definitions.svg#TextAlt"
                                        }
                                      />
                                    </svg>
                                    <span>{column.name}</span>
                                  </button>
                                ))}
                            </div>
                          </div>
                        </div>
                      ) : null}
                      {sortEditorOpen ? (
                        <div
                          className="absolute top-full right-0 z-20 mt-2 rounded-sm border border-slate-200 bg-white text-sm text-slate-700 shadow-2xl"
                          style={{ minWidth: 320, overflow: "visible" }}
                        >
                          <div className="flex items-center justify-between px-4 py-3">
                            <span className="text-[13px] font-semibold text-slate-800">
                              Sort by
                            </span>
                            <div />
                          </div>
                          <div className="mx-4 h-px bg-slate-200" />
                          <div
                            className="px-4 py-2"
                            style={{
                              minHeight: 70,
                              maxHeight: sortDirMenuOpen
                                ? "none"
                                : "calc(-380px + 100vh)",
                              overflow: sortDirMenuOpen
                                ? "visible"
                                : addSortMenuOpen
                                  ? "hidden"
                                  : "auto",
                            }}
                          >
                            {sortBy.map((sort, _index) => {
                              const column = columns.find(
                                (c) => c.id === sort.columnId,
                              );
                              if (!column) return null;
                              return (
                                <div
                                  key={sort.columnId}
                                  className="flex items-center gap-2 py-1"
                                >
                                  {/* Field pill */}
                                  <div className="mr-1" style={{ width: 240 }}>
                                    <div className="relative">
                                      <button
                                        type="button"
                                        className="flex w-full items-center justify-between rounded border border-slate-200 bg-white px-2 text-[13px] text-slate-700 hover:bg-slate-50"
                                        style={{ height: 28 }}
                                      >
                                        <span className="truncate text-left">
                                          {column.name}
                                        </span>
                                        <svg
                                          width="16"
                                          height="16"
                                          viewBox="0 0 16 16"
                                          className="ml-2 flex-none"
                                          style={{
                                            shapeRendering:
                                              "geometricPrecision",
                                          }}
                                        >
                                          <use
                                            fill="currentColor"
                                            href="/icons/icon_definitions.svg#ChevronDown"
                                          />
                                        </svg>
                                      </button>
                                    </div>
                                  </div>
                                  {/* Direction pill */}
                                  <div
                                    className="mr-1"
                                    style={{ width: 120, height: 28 }}
                                  >
                                    <div className="relative h-full">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSortDirMenuOpen((open) =>
                                            open === sort.columnId
                                              ? null
                                              : sort.columnId,
                                          )
                                        }
                                        className="flex h-full w-full items-center justify-between rounded border border-slate-200 bg-white px-2 text-[13px] text-slate-700 hover:bg-slate-50"
                                      >
                                        <span className="truncate text-left">
                                          {column.type === "number"
                                            ? sort.direction === "asc"
                                              ? "1 → 9"
                                              : "9 → 1"
                                            : sort.direction === "asc"
                                              ? "A → Z"
                                              : "Z → A"}
                                        </span>
                                        <svg
                                          width="16"
                                          height="16"
                                          viewBox="0 0 16 16"
                                          className="ml-2 flex-none"
                                          style={{
                                            shapeRendering:
                                              "geometricPrecision",
                                          }}
                                        >
                                          <use
                                            fill="currentColor"
                                            href="/icons/icon_definitions.svg#ChevronDown"
                                          />
                                        </svg>
                                      </button>
                                      {sortDirMenuOpen === sort.columnId ? (
                                        <div className="absolute top-full left-0 z-30 w-full rounded-sm border border-slate-200 bg-white text-sm text-slate-700 shadow-2xl">
                                          <div className="py-1">
                                            {(column.type === "number"
                                              ? ([
                                                  { v: "asc", l: "1 → 9" },
                                                  { v: "desc", l: "9 → 1" },
                                                ] as const)
                                              : ([
                                                  { v: "asc", l: "A → Z" },
                                                  { v: "desc", l: "Z → A" },
                                                ] as const)
                                            ).map((opt) => (
                                              <button
                                                key={opt.v}
                                                type="button"
                                                onClick={() => {
                                                  handleUpdateSortDirection(
                                                    sort.columnId,
                                                    opt.v,
                                                  );
                                                  setSortDirMenuOpen(null);
                                                }}
                                                className="flex w-full items-center px-3 py-2 text-left hover:bg-slate-50"
                                              >
                                                {opt.l}
                                              </button>
                                            ))}
                                          </div>
                                        </div>
                                      ) : null}
                                    </div>
                                  </div>
                                  {/* Remove */}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveSort(sort.columnId)
                                    }
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                                    aria-label="Remove sort"
                                  >
                                    <svg
                                      width="16"
                                      height="16"
                                      viewBox="0 0 16 16"
                                      className="flex-none"
                                      style={{
                                        shapeRendering: "geometricPrecision",
                                      }}
                                    >
                                      <use
                                        fill="currentColor"
                                        href="/icons/icon_definitions.svg#X"
                                      />
                                    </svg>
                                  </button>
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    aria-roledescription="sortable"
                                    aria-disabled={false}
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                                  >
                                    <svg
                                      width="16"
                                      height="16"
                                      viewBox="0 0 16 16"
                                      className="flex-none"
                                      style={{
                                        shapeRendering: "geometricPrecision",
                                      }}
                                    >
                                      <use
                                        fill="currentColor"
                                        href="/icons/icon_definitions.svg#DotsSixVertical"
                                      />
                                    </svg>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          {sortBy.length < columns.length && (
                            <div className="relative px-4 pb-2">
                              <button
                                type="button"
                                onClick={() => setAddSortMenuOpen((o) => !o)}
                                className="flex h-8 w-full items-center gap-2 text-[13px] text-slate-700 hover:text-slate-800"
                              >
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 16 16"
                                  className="mr-2 text-slate-500"
                                  style={{
                                    shapeRendering: "geometricPrecision",
                                  }}
                                >
                                  <use
                                    fill="currentColor"
                                    href="/icons/icon_definitions.svg#Plus"
                                  />
                                </svg>
                                <span>Add another sort</span>
                              </button>
                              {addSortMenuOpen ? (
                                <div
                                  className="absolute top-full left-0 z-30 mt-1 w-[420px] rounded-sm border border-slate-200 bg-white text-sm text-slate-700 shadow-2xl"
                                  style={{
                                    left: 12,
                                    transform: "translateY(-12px)",
                                  }}
                                >
                                  <div className="px-4 pt-3 pb-2">
                                    <input
                                      type="text"
                                      value={addSortSearch}
                                      onChange={(e) =>
                                        setAddSortSearch(e.target.value)
                                      }
                                      placeholder="Find a field"
                                      className="w-full bg-transparent text-[13px] placeholder-slate-400 outline-none"
                                    />
                                  </div>
                                  <div className="py-1">
                                    {columns
                                      .filter(
                                        (c) =>
                                          !sortBy.find(
                                            (s) => s.columnId === c.id,
                                          ),
                                      )
                                      .filter((c) =>
                                        c.name
                                          .toLowerCase()
                                          .includes(
                                            addSortSearch.trim().toLowerCase(),
                                          ),
                                      )
                                      .map((c) => (
                                        <button
                                          key={c.id}
                                          type="button"
                                          onClick={() => {
                                            handleSelectColumnForSort(c.id);
                                            setAddSortMenuOpen(false);
                                            setAddSortSearch("");
                                          }}
                                          className="flex w-full items-center gap-2 px-4 py-1 text-left text-[13px] text-slate-700 transition hover:bg-slate-100"
                                        >
                                          <svg
                                            width="16"
                                            height="16"
                                            viewBox="0 0 16 16"
                                            className="flex-none text-slate-700"
                                            style={{
                                              shapeRendering:
                                                "geometricPrecision",
                                            }}
                                          >
                                            <use
                                              fill="currentColor"
                                              href={
                                                c.type === "number"
                                                  ? "/icons/icon_definitions.svg#HashStraight"
                                                  : "/icons/icon_definitions.svg#TextAlt"
                                              }
                                            />
                                          </svg>
                                          <span>{c.name}</span>
                                        </button>
                                      ))}
                                  </div>
                                </div>
                              ) : null}
                            </div>
                          )}
                          <div
                            className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-2"
                            style={{ minHeight: 44 }}
                          >
                            <button
                              type="button"
                              className="flex items-center gap-2 px-2 py-1 text-[13px] text-slate-700"
                              onClick={() => setAutoSort((v) => !v)}
                            >
                              <span
                                className={`pill flex h-2 w-[12.8px] items-center rounded-full p-[2px] transition-colors ${autoSort ? "justify-end bg-emerald-500" : "justify-start bg-slate-300"}`}
                              >
                                <span className="circle h-1 w-1 rounded-full bg-white" />
                              </span>
                              <span>Automatically sort records</span>
                            </button>
                            <div />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                }
                if (action.label === "Hide fields") {
                  const hiddenCount = hiddenColumnIds.length;
                  const label =
                    hiddenCount > 0
                      ? `${hiddenCount} hidden fields`
                      : "Hide fields";
                  const filteredColumns = (columns ?? []).filter((c) =>
                    c.name
                      .toLowerCase()
                      .includes(hideSearch.trim().toLowerCase()),
                  );
                  return (
                    <div
                      key={`${action.label || "icon"}-${idx}`}
                      className="relative"
                      ref={hideContainerRef}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSortOpen(false);
                          setSortEditorOpen(false);
                          setHideOpen((open) => !open);
                        }}
                        className={`flex items-center gap-2 rounded-sm px-1 py-0.5 transition hover:bg-slate-100 ${
                          hideOpen || hiddenCount > 0
                            ? "bg-blue-50 text-blue-700"
                            : ""
                        }`}
                        aria-label="Hide fields"
                        aria-haspopup="true"
                        aria-expanded={hideOpen}
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 16 16"
                          className="flex-none"
                          style={{ shapeRendering: "geometricPrecision" }}
                        >
                          <use
                            fill="currentColor"
                            href="/icons/icon_definitions.svg#EyeSlash"
                          />
                        </svg>
                        <span>{label}</span>
                      </button>
                      {hideOpen ? (
                        <div className="absolute top-full right-0 z-20 mt-2 w-80 rounded-sm border border-slate-200 bg-white text-sm text-slate-700 shadow-2xl">
                          <div className="px-4 pt-2">
                            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                              <input
                                value={hideSearch}
                                onChange={(e) => setHideSearch(e.target.value)}
                                placeholder="Find a field"
                                className="flex-1 bg-transparent px-0 py-1.5 text-sm text-slate-700 outline-none placeholder:text-slate-400"
                              />
                              <button
                                type="button"
                                className="flex h-6 w-6 items-center justify-center rounded text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                                aria-label="Help"
                              >
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 16 16"
                                  className="flex-none"
                                  style={{
                                    shapeRendering: "geometricPrecision",
                                  }}
                                >
                                  <use
                                    fill="currentColor"
                                    href="/icons/icon_definitions.svg#Question"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                          <div className="max-h-72 overflow-auto px-2 py-1">
                            {(filteredColumns.length > 0
                              ? filteredColumns
                              : columns
                            ).map((col) => {
                              const hidden = hiddenColumnIds.includes(col.id);
                              return (
                                <button
                                  key={col.id}
                                  type="button"
                                  onClick={() => handleToggleHidden(col.id)}
                                  className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-[13px] text-slate-700 transition hover:bg-slate-50"
                                >
                                  <span
                                    className={`pill flex h-2 w-[12.8px] items-center rounded-full p-[2px] transition-colors ${
                                      hidden
                                        ? "justify-start bg-slate-300"
                                        : "justify-end bg-emerald-500"
                                    }`}
                                  >
                                    <span className="circle h-1 w-1 rounded-full bg-white" />
                                  </span>
                                  <span className="mr-1 ml-2 flex-none text-[12px] font-semibold text-slate-700">
                                    {col.type === "number" ? "#" : "A"}
                                  </span>
                                  <span className="truncate">{col.name}</span>
                                  <span className="ml-auto text-slate-400">
                                    <svg
                                      width="16"
                                      height="16"
                                      viewBox="0 0 16 16"
                                      className="flex-none"
                                      style={{
                                        shapeRendering: "geometricPrecision",
                                      }}
                                    >
                                      <use
                                        fill="currentColor"
                                        href="/icons/icon_definitions.svg#DotsSixVertical"
                                      />
                                    </svg>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between gap-2 px-4 pt-2 pb-2">
                            <button
                              type="button"
                              onClick={handleHideAll}
                              className="flex-1 rounded-sm bg-slate-100 px-2.5 py-1 text-center text-[13px] text-slate-600 transition hover:bg-slate-200"
                            >
                              Hide all
                            </button>
                            <button
                              type="button"
                              onClick={handleShowAll}
                              className="flex-1 rounded-sm bg-slate-100 px-2.5 py-1 text-center text-[13px] text-slate-600 transition hover:bg-slate-200"
                            >
                              Show all
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                }
                return (
                  <button
                    key={`${action.label || "icon"}-${idx}`}
                    className="flex items-center gap-2 rounded-sm px-1 py-0.5 transition hover:bg-slate-100"
                  >
                    {action.icon}
                    {action.label ? <span>{action.label}</span> : null}
                  </button>
                );
              })}
              {base?.tables?.[0] ? (
                <button
                  type="button"
                  onClick={() => void handleGenerateRows()}
                  disabled={generateBulk.isPending}
                  className="flex items-center gap-2 rounded-lg border border-transparent bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-600 transition hover:border-blue-100 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {generateBulk.isPending ? (
                    <>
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
                      <span>Seeding rows…</span>
                    </>
                  ) : (
                    <>
                      <svg
                        viewBox="0 0 20 20"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                      >
                        <path d="M4 10h12M10 4v12" />
                      </svg>
                      <span>Generate 100k rows</span>
                    </>
                  )}
                </button>
              ) : null}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setSortOpen(false);
                    setSearchOpen((open) => !open);
                  }}
                  className={`rounded-sm p-1 transition hover:bg-slate-100 ${
                    searchOpen ? "bg-slate-100" : ""
                  }`}
                  title="Find in view"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    className="icon flex-none"
                    style={{ shapeRendering: "geometricPrecision" }}
                  >
                    <use
                      fill="currentColor"
                      href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#MagnifyingGlass"
                    />
                  </svg>
                </button>
                {searchOpen ? (
                  <div className="absolute top-full right-0 z-20 mt-2 w-80 rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-xl">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1">
                        <input
                          ref={searchInputRef}
                          value={searchInput}
                          onChange={(event) =>
                            setSearchInput(event.target.value)
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              handleNextMatch();
                            } else if (event.key === "ArrowUp") {
                              event.preventDefault();
                              handlePreviousMatch();
                            } else if (event.key === "ArrowDown") {
                              event.preventDefault();
                              handleNextMatch();
                            }
                          }}
                          placeholder="Find in view"
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                        />
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span>
                          {matchSummary.totalCells > 0
                            ? `${Math.max(activeMatchIndex + 1, 1)} of ${matchSummary.totalCells}`
                            : `0 of ${matchSummary.totalCells}`}
                        </span>
                        <div className="flex overflow-hidden rounded-md border border-slate-200">
                          <button
                            type="button"
                            onClick={handlePreviousMatchWithLoop}
                            disabled={matchSummary.totalCells === 0}
                            className="flex h-6 w-6 items-center justify-center bg-white text-slate-500 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <svg
                              viewBox="0 0 16 16"
                              className="h-3 w-3"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                            >
                              <path
                                d="m4 10 4-4 4 4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={handleNextMatch}
                            disabled={matchSummary.totalCells === 0}
                            className="flex h-6 w-6 items-center justify-center bg-white text-slate-500 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <svg
                              viewBox="0 0 16 16"
                              className="h-3 w-3"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                            >
                              <path
                                d="m4 6 4 4 4-4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCloseSearch}
                        className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                        aria-label="Close search"
                      >
                        <svg
                          viewBox="0 0 16 16"
                          className="h-3.5 w-3.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                        >
                          <path
                            d="m4 4 8 8m0-8L4 12"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                    </div>
                    <p className="mt-2 text-[11px] text-slate-500">
                      {debouncedSearch
                        ? matchSummary.totalCells > 0
                          ? `Found no fields and ${matchSummary.totalCells} cell${
                              matchSummary.totalCells === 1 ? "" : "s"
                            } (within ${matchSummary.recordCount} record${
                              matchSummary.recordCount === 1 ? "" : "s"
                            })`
                          : "No matches found"
                        : "Type to search within this view."}
                    </p>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          <div
            ref={viewSidebarRef}
            className="fixed z-40 w-[280px] border-r border-slate-200 bg-white shadow-xl transition-transform duration-200 ease-out"
            style={{
              top: viewSidebarTop,
              left: viewSidebarLeft,
              bottom: 0,
              transform: viewSidebarVisible
                ? "translateX(0)"
                : "translateX(calc(-100% - 96px))",
              opacity: viewSidebarVisible ? 1 : 0,
              pointerEvents: viewSidebarVisible ? "auto" : "none",
            }}
            onMouseEnter={() => {
              if (viewSidebarHoverTimerRef.current) {
                clearTimeout(viewSidebarHoverTimerRef.current);
                viewSidebarHoverTimerRef.current = null;
              }
              setViewSidebarButtonHover(false);
              setViewSidebarPanelHover(true);
            }}
            onMouseLeave={() => {
              if (viewSidebarHoverTimerRef.current) {
                clearTimeout(viewSidebarHoverTimerRef.current);
              }
              viewSidebarHoverTimerRef.current = setTimeout(() => {
                setViewSidebarPanelHover(false);
                viewSidebarHoverTimerRef.current = null;
              }, 150);
            }}
          >
            <nav className="relative h-full overflow-hidden">
              <div className="flex h-full flex-col">
                <div className="flex flex-col gap-2 px-3 pt-3 pb-2">
                  <button
                    ref={createViewButtonRef}
                    type="button"
                    onClick={() => {
                      const rect =
                        createViewButtonRef.current?.getBoundingClientRect();
                      if (rect) {
                        setCreateViewMenuPos({
                          top: rect.bottom + 4,
                          left: rect.right + 8,
                        });
                      }
                      setCreateViewMenuOpen((o) => !o);
                    }}
                    className="flex w-full items-center rounded-md px-3 py-2 text-[13px] text-slate-800 hover:bg-slate-50"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      className="flex-none"
                      style={{ shapeRendering: "geometricPrecision" }}
                    >
                      <use
                        fill="currentColor"
                        href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#Plus"
                      />
                    </svg>
                    <span className="ml-3 truncate">Create new...</span>
                  </button>
                  <div className="px-3">
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="Find a view"
                        className="w-full bg-transparent py-1.5 pr-2 pl-6 text-[13px] text-slate-500 placeholder-slate-400 outline-none"
                      />
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 16 16"
                        className="absolute top-1/2 left-0 -translate-y-1/2 text-slate-400"
                        style={{ shapeRendering: "geometricPrecision" }}
                      >
                        <use
                          fill="currentColor"
                          href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#MagnifyingGlass"
                        />
                      </svg>
                    </div>
                  </div>
                </div>
                <div className="flex-auto overflow-y-auto">
                  <ul role="listbox" className="py-1">
                    {viewsListQuery.data?.map((view) => (
                      <li key={view.id} className="px-2 py-1">
                        <button
                          type="button"
                          onClick={() => setActiveViewId(view.id)}
                          className={`flex w-full items-center rounded-md px-3 py-2 text-left ${
                            activeViewId === view.id
                              ? "bg-slate-100"
                              : "hover:bg-slate-50"
                          }`}
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            className="flex-none"
                            style={{ shapeRendering: "geometricPrecision" }}
                          >
                            <use
                              fill="rgb(22, 110, 225)"
                              href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#GridFeature"
                            />
                          </svg>
                          <span
                            className={`ml-2 truncate text-[13px] ${
                              activeViewId === view.id
                                ? "font-semibold text-slate-900"
                                : "text-slate-700"
                            }`}
                          >
                            {view.name}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </nav>
          </div>
        </div>
        <div
          className="min-h-0 flex-1 overflow-hidden bg-white pt-0 transition-[padding] duration-200 ease-out"
          style={{ paddingLeft: viewSidebarVisible ? 280 : 0 }}
        >
          {isLoading ? (
            <p className="text-sm text-slate-500">Loading base data…</p>
          ) : isError || !base ? (
            <p className="text-sm text-rose-500">
              Unable to load this base. It may have been removed or you may not
              have access.
            </p>
          ) : base.tables.length === 0 ? (
            <p className="text-sm text-slate-500">
              No tables yet. Create one to start adding columns and rows.
            </p>
          ) : (
            <TableGrid
              key={activeViewId ?? "default"}
              tableId={tableId!}
              onSavingStateChange={handleSavingStateChange}
              searchTerm={debouncedSearch}
              activeMatchIndex={activeMatchIndex}
              onMatchSummaryChange={setMatchSummary}
              onActiveMatchIndexChange={setActiveMatchIndex}
              sortBy={sortBy}
              hiddenColumnIds={hiddenColumnIds}
              filters={appliedFilters}
              highlightedColumnIds={activeFilterColumnIds}
            />
          )}
        </div>
        <footer
          className="flex h-[34px] shrink-0 items-center border-t border-slate-200 bg-white px-6 text-[12px] text-slate-600 transition-[padding] duration-200 ease-out"
          style={{ paddingLeft: viewSidebarVisible ? 296 : undefined }}
        >
          <span>
            {typeof filteredCountQuery.data?.count === "number"
              ? `${filteredCountQuery.data.count.toLocaleString()} record${filteredCountQuery.data.count === 1 ? "" : "s"}`
              : "—"}
          </span>
        </footer>
      </div>

      {createViewMenuOpen ? (
        <div
          ref={createViewMenuRef}
          role="dialog"
          tabIndex={-1}
          className="rounded-lg border border-slate-200 bg-white shadow-xl"
          style={{
            position: "fixed",
            top: createViewMenuPos.top,
            left: createViewMenuPos.left,
            width: 240,
            zIndex: 50,
            maxHeight: 456,
            maxWidth: 706,
            overflowY: "auto",
          }}
        >
          <ul
            role="menu"
            tabIndex={-1}
            aria-label="Create new..."
            className="p-2"
          >
            <li
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                const barsRect = viewBarRef.current?.getBoundingClientRect();
                const sidebarRect =
                  viewSidebarRef.current?.getBoundingClientRect();
                if (sidebarRect) {
                  const top = Math.round((barsRect?.bottom ?? 0) + 8);
                  const left = Math.round(sidebarRect.right + 4);
                  setCreateGridDialogPos({ top, left });
                }
                setNewViewName(
                  `Grid ${(viewsListQuery.data?.length ?? 0) + 1}`,
                );
                setCreateViewMenuOpen(false);
                setCreateGridDialogOpen(true);
              }}
              className="flex w-full cursor-pointer items-center rounded px-2 py-2 text-[13px] hover:bg-slate-100"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                className="mr-2 flex-none"
                style={{ shapeRendering: "geometricPrecision" }}
              >
                <use
                  fill="rgb(22, 110, 225)"
                  href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#GridFeature"
                />
              </svg>
              <span className="flex-auto truncate select-none">Grid</span>
            </li>
            <li
              role="menuitem"
              tabIndex={-1}
              className="flex w-full cursor-pointer items-center rounded px-2 py-2 text-[13px] hover:bg-slate-100"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                className="mr-2 flex-none"
                style={{ shapeRendering: "geometricPrecision" }}
              >
                <use
                  fill="rgb(213, 68, 1)"
                  href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#CalendarFeature"
                />
              </svg>
              <span className="flex-auto truncate select-none">Calendar</span>
            </li>
            <li
              role="menuitem"
              tabIndex={-1}
              className="flex w-full cursor-pointer items-center rounded px-2 py-2 text-[13px] hover:bg-slate-100"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                className="mr-2 flex-none"
                style={{ shapeRendering: "geometricPrecision" }}
              >
                <use
                  fill="rgb(124, 55, 239)"
                  href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#GalleryFeature"
                />
              </svg>
              <span className="flex-auto truncate select-none">Gallery</span>
            </li>
            <li
              role="menuitem"
              tabIndex={-1}
              className="flex w-full cursor-pointer items-center rounded px-2 py-2 text-[13px] hover:bg-slate-100"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                className="mr-2 flex-none"
                style={{ shapeRendering: "geometricPrecision" }}
              >
                <use
                  fill="rgb(4, 138, 14)"
                  href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#KanbanFeature"
                />
              </svg>
              <span className="flex-auto truncate select-none">Kanban</span>
            </li>
            <li
              role="menuitem"
              tabIndex={-1}
              className="flex w-full cursor-pointer items-center rounded px-2 py-2 text-[13px] hover:bg-slate-100"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                className="mr-2 flex-none"
                style={{ shapeRendering: "geometricPrecision" }}
              >
                <use
                  fill="rgb(220, 4, 59)"
                  href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#TimelineFeature"
                />
              </svg>
              <span className="flex-auto truncate select-none">
                Timeline
                <span className="ml-2 inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    className="mr-1 flex-none"
                    style={{ shapeRendering: "geometricPrecision" }}
                  >
                    <use
                      fill="currentColor"
                      href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#AirtablePlusFill"
                    />
                  </svg>
                  Team
                </span>
              </span>
            </li>
            <li
              role="menuitem"
              tabIndex={-1}
              className="flex w-full cursor-pointer items-center rounded px-2 py-2 text-[13px] hover:bg-slate-100"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                className="mr-2 flex-none"
                style={{ shapeRendering: "geometricPrecision" }}
              >
                <use
                  fill="rgb(13, 82, 172)"
                  href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#ListFeature"
                />
              </svg>
              <span className="flex-auto truncate select-none">List</span>
            </li>
            <li
              role="menuitem"
              tabIndex={-1}
              className="flex w-full cursor-pointer items-center rounded px-2 py-2 text-[13px] hover:bg-slate-100"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                className="mr-2 flex-none"
                style={{ shapeRendering: "geometricPrecision" }}
              >
                <use
                  fill="rgb(13, 127, 120)"
                  href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#Gantt"
                />
              </svg>
              <span className="flex-auto truncate select-none">
                Gantt
                <span className="ml-2 inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    className="mr-1 flex-none"
                    style={{ shapeRendering: "geometricPrecision" }}
                  >
                    <use
                      fill="currentColor"
                      href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#AirtablePlusFill"
                    />
                  </svg>
                  Team
                </span>
              </span>
            </li>
            <li
              role="presentation"
              className="mx-2 my-2 bg-slate-200"
              style={{ height: 1 }}
            />
            <li
              role="menuitem"
              tabIndex={-1}
              className="flex w-full cursor-pointer items-center rounded px-2 py-2 text-[13px] hover:bg-slate-100"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                className="mr-2 flex-none"
                style={{ shapeRendering: "geometricPrecision" }}
              >
                <use
                  fill="rgb(221, 4, 168)"
                  href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#Form"
                />
              </svg>
              <span className="flex-auto truncate select-none">Form</span>
            </li>
            <li
              role="presentation"
              className="mx-2 my-2 bg-slate-200"
              style={{ height: 1 }}
            />
            <li
              role="menuitem"
              tabIndex={-1}
              className="flex w-full cursor-pointer items-center rounded px-2 py-2 text-[13px] hover:bg-slate-100"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                className="mr-2 flex-none"
                style={{ shapeRendering: "geometricPrecision" }}
              >
                <use
                  fill="currentColor"
                  href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#SwimlanesFeature"
                />
              </svg>
              <span className="flex-auto truncate select-none">
                Section
                <span className="ml-2 inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    className="mr-1 flex-none"
                    style={{ shapeRendering: "geometricPrecision" }}
                  >
                    <use
                      fill="currentColor"
                      href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#AirtablePlusFill"
                    />
                  </svg>
                  Team
                </span>
              </span>
            </li>
          </ul>
        </div>
      ) : null}

      {createGridDialogOpen ? (
        <div
          ref={createGridDialogRef}
          role="dialog"
          tabIndex={-1}
          className="rounded-lg border border-slate-200 bg-white shadow-xl"
          style={{
            position: "fixed",
            width: 400,
            zIndex: 50,
            top: createGridDialogPos.top,
            left: createGridDialogPos.left,
          }}
        >
          <div className="p-4">
            <div className="flex w-full flex-auto flex-col pt-2">
              <input
                aria-label="Update view name"
                type="text"
                className="flex-auto rounded-lg bg-white px-3 py-2 text-lg font-semibold text-slate-900 shadow-sm outline-none focus:ring-2 focus:ring-blue-500"
                maxLength={256}
                value={newViewName}
                onChange={(e) => setNewViewName(e.target.value)}
              />
              <div
                className="my-2 pl-1 text-[13px]"
                style={{ minHeight: 18 }}
              />
            </div>
            <div className="flex-auto pb-2 text-base font-semibold">
              Who can edit
            </div>
            <div className="pb-2">
              <ul role="radiogroup" tabIndex={0} className="flex items-center">
                <li
                  className="mr-4 flex cursor-pointer"
                  role="radio"
                  aria-checked={viewEditMode === "collaborative"}
                  onClick={() => setViewEditMode("collaborative")}
                >
                  <div
                    aria-checked={viewEditMode === "collaborative"}
                    className="inline-flex flex-none items-center justify-center rounded-full border-2 border-slate-300 bg-white"
                    style={{ width: 16, height: 16 }}
                  >
                    {viewEditMode === "collaborative" ? (
                      <div
                        className="rounded-full bg-blue-600"
                        style={{ width: 8, height: 8 }}
                      />
                    ) : (
                      <div
                        className="rounded-full"
                        style={{ width: 8, height: 8 }}
                      />
                    )}
                  </div>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    className="mx-1 flex-none"
                    style={{ shapeRendering: "geometricPrecision" }}
                  >
                    <use
                      fill="currentColor"
                      href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#UsersThree"
                    />
                  </svg>
                  <span className="mr-1 text-[13px]">Collaborative</span>
                </li>
                <li
                  className="mr-4 flex cursor-pointer"
                  role="radio"
                  aria-checked={viewEditMode === "personal"}
                  onClick={() => setViewEditMode("personal")}
                >
                  <div
                    aria-checked={viewEditMode === "personal"}
                    className="inline-flex flex-none items-center justify-center rounded-full border-2 border-slate-300 bg-white"
                    style={{ width: 16, height: 16 }}
                  >
                    {viewEditMode === "personal" ? (
                      <div
                        className="rounded-full bg-blue-600"
                        style={{ width: 8, height: 8 }}
                      />
                    ) : (
                      <div
                        className="rounded-full"
                        style={{ width: 8, height: 8 }}
                      />
                    )}
                  </div>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    className="mx-1 flex-none"
                    style={{ shapeRendering: "geometricPrecision" }}
                  >
                    <use
                      fill="currentColor"
                      href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#User"
                    />
                  </svg>
                  <span className="mr-1 text-[13px]">Personal</span>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    className="mr-1 flex-none text-blue-600"
                    style={{ shapeRendering: "geometricPrecision" }}
                  >
                    <use
                      fill="currentColor"
                      href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#UpsellStar"
                    />
                  </svg>
                </li>
                <li
                  className="mr-4 flex cursor-pointer"
                  role="radio"
                  aria-checked={viewEditMode === "locked"}
                  onClick={() => setViewEditMode("locked")}
                >
                  <div
                    aria-checked={viewEditMode === "locked"}
                    className="inline-flex flex-none items-center justify-center rounded-full border-2 border-slate-300 bg-white"
                    style={{ width: 16, height: 16 }}
                  >
                    {viewEditMode === "locked" ? (
                      <div
                        className="rounded-full bg-blue-600"
                        style={{ width: 8, height: 8 }}
                      />
                    ) : (
                      <div
                        className="rounded-full"
                        style={{ width: 8, height: 8 }}
                      />
                    )}
                  </div>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    className="mx-1 flex-none"
                    style={{ shapeRendering: "geometricPrecision" }}
                  >
                    <use
                      fill="currentColor"
                      href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#Lock"
                    />
                  </svg>
                  <span className="mr-1 text-[13px]">Locked</span>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    className="mr-1 flex-none text-blue-600"
                    style={{ shapeRendering: "geometricPrecision" }}
                  >
                    <use
                      fill="currentColor"
                      href="/icons/icon_definitions.svg?v=7e5e412db1688836c034e0fb6f990eee#UpsellStar"
                    />
                  </svg>
                </li>
              </ul>
              <div className="mt-2 text-[13px] text-slate-500">
                All collaborators can edit the configuration
              </div>
            </div>
            <div className="flex items-center justify-end pt-4">
              <button
                type="button"
                onClick={() => setCreateGridDialogOpen(false)}
                className="mr-2 cursor-pointer items-center justify-center rounded-lg px-4 py-2 text-[13px] text-slate-700 hover:bg-slate-100"
              >
                <span className="truncate select-none">Cancel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (tableId) {
                    const name =
                      (newViewName ?? "").trim() ||
                      `Grid ${(viewsListQuery.data?.length ?? 0) + 1}`;
                    createViewMutation.mutate({
                      tableId,
                      name,
                      config: {
                        hiddenColumnIds,
                        filters:
                          appliedFilters.length > 0
                            ? appliedFilters.map((f) => ({
                                columnId: f.columnId,
                                operator: f.op,
                                value: String(f.value ?? ""),
                              }))
                            : undefined,
                        sortBy: sortBy.length > 0 ? sortBy : undefined,
                      },
                    });
                  }
                  setCreateGridDialogOpen(false);
                }}
                className="cursor-pointer items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:bg-blue-700"
              >
                <span className="truncate select-none">Create new view</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
