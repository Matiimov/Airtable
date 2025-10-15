"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { signOut } from "next-auth/react";

import { TableGrid, type SavingStatus } from "./_components/table-grid";
import { api } from "@/trpc/react";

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

  const baseName = base?.name ?? "Untitled Base";
  const baseInitials = baseName.slice(0, 2).toUpperCase();
  const userInitial =
    base?.user?.name?.at(0)?.toUpperCase() ??
    base?.user?.email?.at(0)?.toUpperCase() ??
    "U";
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [savingStatus, setSavingStatus] = useState<SavingStatus>("idle");
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generateBulk = api.row.generateBulk.useMutation({
    onSuccess: async (result, variables) => {
      await utils.row.getByTableIdInfinite.invalidate({
        tableId: variables.tableId,
      });
      console.info(
        `Generated ${result.created.toLocaleString()} rows for testing.`,
      );
    },
    onError: (error) => {
      console.error(error);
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

  const handleGenerateRows = useCallback(async () => {
    const tableId = base?.tables?.[0]?.id;
    if (!tableId || generateBulk.isPending) return;
    try {
      await generateBulk.mutateAsync({ tableId });
    } catch {
      // handled in onError
    }
  }, [base?.tables, generateBulk]);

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
          <button className="flex h-10 w-10 items-center justify-center rounded-lg border border-transparent text-slate-400 transition hover:border-slate-200 hover:bg-slate-50" title="Loading">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.75v2.5m5.303.447-1.768 1.768m4.465 4.285h-2.5m-.447 5.303-1.768-1.768M12 19.25v-2.5m-5.303-.447 1.768-1.768m-4.465-4.285h2.5m.447-5.303 1.768 1.768" />
            </svg>
          </button>
        </div>
        <div className="space-y-4 pb-2">
          <button className="flex h-10 w-10 items-center justify-center rounded-full border border-transparent text-slate-500 transition hover:border-slate-200 hover:bg-slate-50" title="Help">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15.75v-.75m0 0a3 3 0 0 0-1.113-2.31c-.9-.72-1.512-1.23-1.512-2.19 0-1.26 1.02-2.28 2.625-2.28 1.092 0 1.98.48 2.496 1.26m-2.964 9.27h.012" />
              <circle cx="12" cy="12" r="9" />
            </svg>
          </button>
          <button className="flex h-10 w-10 items-center justify-center rounded-full border border-transparent text-slate-500 transition hover:border-slate-200 hover:bg-slate-50" title="Notifications">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6a3 3 0 0 0-3 3v1.05c0 .424-.133.838-.38 1.18l-.703.985A2.25 2.25 0 0 0 7.25 14h9.5a2.25 2.25 0 0 0 1.333-4.03l-.703-.986A1.95 1.95 0 0 1 17 10.05V9a3 3 0 0 0-3-3m0 0a3 3 0 0 1 3 3m-3-3V5.25m0 11.5a2.25 2.25 0 0 1-4.5 0" />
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
              <div className="absolute bottom-12 right-0 w-52 rounded-xl border border-slate-200 bg-white py-3 text-sm shadow-lg">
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

      <div className="flex-1 overflow-hidden">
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
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M6 8l4 4 4-4" />
              </svg>
            </button>
            <button className="flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-rose-200 hover:bg-white">
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M10 4v12" />
                <path d="M4 10h12" />
              </svg>
            </button>
            <button className="flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-rose-200 hover:bg-white">
              + Add or import
            </button>
            <button className="ml-auto flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-rose-200 hover:bg-white">
              Tools
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M6 8l4 4 4-4" />
              </svg>
            </button>
          </div>
        </div>

        <div className="border-b border-slate-200 bg-white">
          <div className="flex flex-wrap items-center gap-3 px-6 py-2 text-sm text-slate-600">
            <button className="flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-slate-200 hover:bg-slate-50">
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M5 6h10M5 10h10M5 14h10" />
              </svg>
            </button>
            <button className="flex items-center gap-1 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-slate-200 hover:bg-slate-50">
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M4 5h8l4 5-4 5H4z" />
              </svg>
              <span>Grid view</span>
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M6 8l4 4 4-4" />
              </svg>
            </button>
            {process.env.NODE_ENV === "development" && base?.tables?.[0] ? (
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
            ].map((action) => (
              <button
                key={action.label}
                className="flex items-center gap-2 rounded-lg border border-transparent px-3 py-1.5 transition hover:border-slate-200 hover:bg-slate-50"
              >
                {action.icon}
                <span>{action.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-auto px-6 pb-6 pt-0">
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
            />
          )}
        </div>
      </div>
    </main>
  );
}
