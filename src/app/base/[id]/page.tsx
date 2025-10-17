"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { signOut } from "next-auth/react";

import { TableGrid, type SavingStatus } from "./_components/table-grid";
import { api } from "@/trpc/react";
import type { RouterOutputs } from "@/trpc/react";

export default function BasePage() {
  const utils = api.useUtils();
  const params = useParams();
  const rawId = params?.id;
  const baseId = useMemo(
    () => (Array.isArray(rawId) ? rawId[0] : rawId),
    [rawId],
  );

  const {
    data: base,
    isLoading,
    isError,
  } = api.base.getById.useQuery(
    { id: baseId ?? "" },
    {
      enabled: typeof baseId === "string" && baseId.length > 0,
    },
  );

  const tableId = base?.tables?.[0]?.id;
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
  const [sortBy, setSortBy] = useState<
    Array<{
      columnId: string;
      direction: "asc" | "desc";
    }>
  >([]);
  const [sortEditorOpen, setSortEditorOpen] = useState(false);
  const generateBulk = api.row.generateBulk.useMutation({
    onMutate: async (variables) => {
      const tableId = variables.tableId;
      const queryInput = {
        tableId,
        limit: 50 as const,
        ...(sortBy.length > 0 ? { sortBy } : {}),
      };

      type RowsPage = RouterOutputs["row"]["getByTableIdInfinite"];
      type RowItem = RowsPage["items"][number];

      const prev = utils.row.getByTableIdInfinite.getInfiniteData(queryInput);
      utils.row.getByTableIdInfinite.setInfiniteData(queryInput, (oldData) => {
        if (!oldData) return oldData;
        const placeholderCount = 50;
        const now = Date.now();
        const placeholders: RowItem[] = Array.from({
          length: placeholderCount,
        }).map((_, idx) => ({
          id: `optimistic-bulk-${now}-${idx}`,
          tableId,
          data: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        }));
        const isDescendingSort =
          sortBy.length > 0 && sortBy[0]?.direction === "desc";
        const pages = oldData.pages.map((p, idx) => {
          if (isDescendingSort && idx === 0) {
            return { ...p, items: [...placeholders, ...p.items] };
          }
          if (!isDescendingSort && idx === oldData.pages.length - 1) {
            return { ...p, items: [...p.items, ...placeholders] };
          }
          return p;
        });
        return { ...oldData, pages };
      });

      return { prev, tableId, queryInput } as const;
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        utils.row.getByTableIdInfinite.setInfiniteData(
          ctx.queryInput,
          ctx.prev,
        );
      }
    },
    onSuccess: async (result, _variables, ctx) => {
      // Remove placeholders and refresh
      utils.row.getByTableIdInfinite.setInfiniteData(
        ctx.queryInput,
        (oldData) => {
          if (!oldData) return oldData;
          type RowsPage = RouterOutputs["row"]["getByTableIdInfinite"];
          const pages = oldData.pages.map((p) => ({
            ...p,
            items: p.items.filter(
              (it) => !String(it.id).startsWith("optimistic-bulk-"),
            ),
          }));
          return { ...oldData, pages };
        },
      );
      await utils.row.getByTableIdInfinite.invalidate(ctx.queryInput);
      console.info(
        `Generated ${result.created.toLocaleString()} rows for testing.`,
      );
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

  const handleGenerateRows = useCallback(async () => {
    const tableId = base?.tables?.[0]?.id;
    if (!tableId || generateBulk.isPending) return;
    try {
      await generateBulk.mutateAsync({ tableId });
    } catch {
      // handled in onError
    }
  }, [base?.tables, generateBulk]);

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
    setSortOpen(false);
    setSortEditorOpen(false);
  }, []);

  const handleSelectColumnForSort = useCallback(
    (columnId: string) => {
      setSortOpen(false);
      setSortEditorOpen(true);
      // Add column if not already in sort list
      if (!sortBy.find((s) => s.columnId === columnId)) {
        setSortBy([...sortBy, { columnId, direction: "asc" }]);
      }
    },
    [sortBy],
  );

  const handleUpdateSortDirection = useCallback(
    (columnId: string, direction: "asc" | "desc") => {
      setSortBy((prev) =>
        prev.map((s) => (s.columnId === columnId ? { ...s, direction } : s)),
      );
    },
    [],
  );

  const handleRemoveSort = useCallback((columnId: string) => {
    setSortBy((prev) => prev.filter((s) => s.columnId !== columnId));
  }, []);

  const handleAddAnotherSort = useCallback(() => {
    setSortEditorOpen(false);
    setSortOpen(true);
  }, []);

  return (
    <main className="flex min-h-screen bg-[#f5f7fb]">
      <aside className="flex w-16 flex-col items-center justify-between border-r border-slate-200 bg-white py-4 shadow-sm">
        <div className="space-y-4">
          <Link
            href="/"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-transparent text-slate-500 transition hover:border-slate-200 hover:bg-slate-50"
            title="Home"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 9.75 12 3l9 6.75V21a.75.75 0 0 1-.75.75h-6.75v-6h-4.5v6H3.75A.75.75 0 0 1 3 21V9.75z"
              />
            </svg>
          </Link>
          <button
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-transparent text-slate-400 transition hover:border-slate-200 hover:bg-slate-50"
            title="Loading"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 4.75v2.5m5.303.447-1.768 1.768m4.465 4.285h-2.5m-.447 5.303-1.768-1.768M12 19.25v-2.5m-5.303-.447 1.768-1.768m-4.465-4.285h2.5m.447-5.303 1.768 1.768"
              />
            </svg>
          </button>
        </div>
        <div className="space-y-4 pb-2">
          <button
            className="flex h-10 w-10 items-center justify-center rounded-full border border-transparent text-slate-500 transition hover:border-slate-200 hover:bg-slate-50"
            title="Help"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 15.75v-.75m0 0a3 3 0 0 0-1.113-2.31c-.9-.72-1.512-1.23-1.512-2.19 0-1.26 1.02-2.28 2.625-2.28 1.092 0 1.98.48 2.496 1.26m-2.964 9.27h.012"
              />
              <circle cx="12" cy="12" r="9" />
            </svg>
          </button>
          <button
            className="flex h-10 w-10 items-center justify-center rounded-full border border-transparent text-slate-500 transition hover:border-slate-200 hover:bg-slate-50"
            title="Notifications"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 6a3 3 0 0 0-3 3v1.05c0 .424-.133.838-.38 1.18l-.703.985A2.25 2.25 0 0 0 7.25 14h9.5a2.25 2.25 0 0 0 1.333-4.03l-.703-.986A1.95 1.95 0 0 1 17 10.05V9a3 3 0 0 0-3-3m0 0a3 3 0 0 1 3 3m-3-3V5.25m0 11.5a2.25 2.25 0 0 1-4.5 0"
              />
            </svg>
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((open) => !open)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white shadow-sm transition hover:brightness-105"
            >
              {userInitial}
            </button>
            {accountMenuOpen ? (
              <div className="absolute right-0 bottom-12 w-52 rounded-xl border border-slate-200 bg-white py-3 text-sm shadow-lg">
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
                  onClick={() => void signOut({ callbackUrl: "/login" })}
                  className="w-full px-4 py-2 text-left text-rose-600 transition hover:bg-rose-50"
                >
                  Log out
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="border-b border-slate-200 bg-white px-8 py-4">
          <div className="flex items-center justify-between gap-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600 text-sm font-semibold text-white">
                {baseInitials}
              </div>
              <button className="flex items-center gap-2 text-lg font-semibold text-slate-900">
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
              <nav className="ml-8 flex items-center gap-6 text-sm font-medium text-slate-500">
                {["Data", "Automations", "Interfaces", "Forms"].map((tab) => (
                  <button
                    key={tab}
                    className={`pb-2 transition ${
                      tab === "Data"
                        ? "border-b-2 border-pink-400 text-slate-900"
                        : "hover:text-slate-700"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </nav>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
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
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition hover:border-slate-300 hover:bg-slate-50"
                title="Base history"
              >
                <svg
                  viewBox="0 0 20 20"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <path
                    d="M10.5 4a6.5 6.5 0 1 1-6.18 4.34"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M3.5 4v3.5H7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M10 6v4l3 1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <span>Trial: 10 days left</span>
              <button className="rounded-full border border-slate-200 px-3 py-1 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50">
                Launch
              </button>
              <button className="rounded-full bg-rose-600 px-4 py-1 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700">
                Share
              </button>
            </div>
          </div>
        </header>

        <div className="border-b border-rose-200 bg-rose-50 px-6 py-3">
          <div className="flex items-center justify-between text-sm text-slate-700">
            <button className="flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-rose-200 hover:bg-white">
              <span>Table 1</span>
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
            <button className="flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-rose-200 hover:bg-white">
              <svg
                viewBox="0 0 20 20"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path d="M10 4v12" />
                <path d="M4 10h12" />
              </svg>
            </button>
            <button className="flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-rose-200 hover:bg-white">
              + Add or import
            </button>
            <button className="ml-auto flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-rose-200 hover:bg-white">
              Tools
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

        <div className="border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between px-6 py-2 text-sm text-slate-600">
            <div className="flex items-center gap-2">
              <button className="flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-slate-200 hover:bg-slate-50">
                <svg
                  viewBox="0 0 20 20"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <path d="M5 6h10M5 10h10M5 14h10" />
                </svg>
              </button>
              <button className="flex items-center gap-1 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-slate-200 hover:bg-slate-50">
                <svg
                  viewBox="0 0 20 20"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <path d="M4 5h8l4 5-4 5H4z" />
                </svg>
                <span>Grid view</span>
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
            <div className="flex flex-wrap items-center gap-2">
              {[
                {
                  label: "Hide fields",
                  icon: (
                    <svg
                      viewBox="0 0 20 20"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    >
                      <path d="M3.75 10s2.25-4.5 6.25-4.5 6.25 4.5 6.25 4.5-2.25 4.5-6.25 4.5S3.75 10 3.75 10z" />
                      <circle cx="10" cy="10" r="1.5" />
                    </svg>
                  ),
                },
                {
                  label: "Filter",
                  icon: (
                    <svg
                      viewBox="0 0 20 20"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    >
                      <path d="M4 4h12l-4.5 5.25V16l-3-2V9.25L4 4z" />
                    </svg>
                  ),
                },
                {
                  label: "Group",
                  icon: (
                    <svg
                      viewBox="0 0 20 20"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    >
                      <path d="M5 7h10M5 13h10M7 5v4m6-4v4m-6 4v4m6-4v4" />
                    </svg>
                  ),
                },
                {
                  label: "Sort",
                  icon: (
                    <svg
                      viewBox="0 0 20 20"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    >
                      <path d="M7 4h6M7 8h4M7 12h2M11 12l2 2 2-2" />
                    </svg>
                  ),
                },
                {
                  label: "Color",
                  icon: (
                    <svg
                      viewBox="0 0 20 20"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    >
                      <path d="M10 4a4 4 0 0 1 4 4c0 2.2-4 8-4 8s-4-5.8-4-8a4 4 0 0 1 4-4z" />
                    </svg>
                  ),
                },
                {
                  label: "Share and sync",
                  icon: (
                    <svg
                      viewBox="0 0 20 20"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    >
                      <path d="M6 8a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm0 8a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm8-4a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm-6.5-.5 5-3m-5-4 5 3" />
                    </svg>
                  ),
                },
              ].map((action) => {
                if (action.label === "Sort") {
                  return (
                    <div key={action.label} className="relative">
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
                        className={`flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-slate-200 hover:bg-slate-50 ${
                          sortOpen || sortEditorOpen || sortBy.length > 0
                            ? "bg-[#f7e6e6]"
                            : ""
                        }`}
                      >
                        {action.icon}
                        <span>{action.label}</span>
                      </button>
                      {sortOpen ? (
                        <div className="absolute top-full right-0 z-20 mt-2 w-72 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 shadow-2xl">
                          <div className="flex items-center justify-between px-4 py-3">
                            <span className="text-[13px] font-semibold text-slate-800">
                              Sort by
                            </span>
                          </div>
                          <div className="h-px w-full bg-slate-200" />
                          <div className="space-y-0.5 py-2">
                            {columns
                              .filter(
                                (col) =>
                                  !sortBy.find((s) => s.columnId === col.id),
                              )
                              .map((column) => (
                                <button
                                  key={column.id}
                                  type="button"
                                  onClick={() =>
                                    handleSelectColumnForSort(column.id)
                                  }
                                  className="flex w-full items-center gap-3 px-4 py-2 text-left text-[13px] text-slate-700 transition hover:bg-slate-50"
                                >
                                  <span className="flex h-5 w-5 items-center justify-center rounded border border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-600">
                                    {column.type === "number" ? "#" : "A"}
                                  </span>
                                  <span>{column.name}</span>
                                </button>
                              ))}
                          </div>
                        </div>
                      ) : null}
                      {sortEditorOpen ? (
                        <div className="absolute top-full right-0 z-20 mt-2 w-96 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 shadow-2xl">
                          <div className="flex items-center justify-between px-4 py-3">
                            <span className="text-[13px] font-semibold text-slate-800">
                              Sort by
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={handleClearSort}
                                className="rounded-md px-2 py-1 text-[12px] text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                              >
                                Clear all
                              </button>
                              <button
                                type="button"
                                onClick={() => setSortEditorOpen(false)}
                                className="text-slate-400 transition hover:text-slate-600"
                              >
                                <svg
                                  viewBox="0 0 16 16"
                                  className="h-4 w-4"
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
                          </div>
                          <div className="h-px w-full bg-slate-200" />
                          <div className="space-y-2 px-4 py-3">
                            {sortBy.map((sort, _index) => {
                              const column = columns.find(
                                (c) => c.id === sort.columnId,
                              );
                              if (!column) return null;
                              return (
                                <div
                                  key={sort.columnId}
                                  className="flex items-center gap-2"
                                >
                                  <button className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-[13px] text-slate-700">
                                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-[10px] font-semibold text-slate-600">
                                      {column.type === "number" ? "#" : "A"}
                                    </span>
                                    <span className="truncate">
                                      {column.name}
                                    </span>
                                  </button>
                                  <select
                                    value={sort.direction}
                                    onChange={(e) =>
                                      handleUpdateSortDirection(
                                        sort.columnId,
                                        e.target.value as "asc" | "desc",
                                      )
                                    }
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-700 transition hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 focus:outline-none"
                                  >
                                    {column.type === "number" ? (
                                      <>
                                        <option value="asc">1 → 9</option>
                                        <option value="desc">9 → 1</option>
                                      </>
                                    ) : (
                                      <>
                                        <option value="asc">A → Z</option>
                                        <option value="desc">Z → A</option>
                                      </>
                                    )}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveSort(sort.columnId)
                                    }
                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                                  >
                                    <svg
                                      viewBox="0 0 16 16"
                                      className="h-4 w-4"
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
                              );
                            })}
                            {sortBy.length < columns.length && (
                              <button
                                type="button"
                                onClick={handleAddAnotherSort}
                                className="flex items-center gap-2 px-3 py-2 text-[13px] text-blue-600 transition hover:text-blue-700"
                              >
                                <svg
                                  viewBox="0 0 16 16"
                                  className="h-4 w-4"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                >
                                  <path
                                    d="M8 3v10M3 8h10"
                                    strokeLinecap="round"
                                  />
                                </svg>
                                <span>Add another sort</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                }
                return (
                  <button
                    key={action.label}
                    className="flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-slate-200 hover:bg-slate-50"
                  >
                    {action.icon}
                    <span>{action.label}</span>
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
                  className={`rounded-lg border border-transparent p-2 transition hover:border-slate-200 hover:bg-slate-50 ${
                    searchOpen ? "bg-slate-100" : ""
                  }`}
                  title="Find in view"
                >
                  <svg
                    viewBox="0 0 20 20"
                    className="h-4 w-4 text-slate-600"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  >
                    <path
                      d="M12.5 12.5l4 4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle cx="9" cy="9" r="5" />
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
        </div>
        <div className="flex-1 overflow-hidden bg-white pt-0">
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
              tableId={base.tables[0]!.id}
              onSavingStateChange={handleSavingStateChange}
              searchTerm={debouncedSearch}
              activeMatchIndex={activeMatchIndex}
              onMatchSummaryChange={setMatchSummary}
              onActiveMatchIndexChange={setActiveMatchIndex}
              sortBy={sortBy}
            />
          )}
        </div>
      </div>
    </main>
  );
}
