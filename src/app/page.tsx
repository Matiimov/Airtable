"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";

type NavItem = {
  label: string;
  href: string;
  icon: React.ReactNode;
  active?: boolean;
  trailing?: React.ReactNode;
};

const navigationItems: NavItem[] = [
  {
    label: "Home",
    href: "/",
    active: true,
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
        <use href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#House" xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#House" />
      </svg>
    ),
  },
  {
    label: "Starred",
    href: "#starred",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
        <use href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Star" xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Star" />
      </svg>
    ),
    trailing: (
      <svg
        viewBox="0 0 20 20"
        className="h-4 w-4 text-slate-300"
        fill="currentColor"
      >
        <path d="M7.293 14.707a1 1 0 0 1 0-1.414L10.586 10 7.293 6.707a1 1 0 0 1 1.414-1.414l4 4a1 1 0 0 1 0 1.414l-4 4a1 1 0 0 1-1.414 0z" />
      </svg>
    ),
  },
  {
    label: "Shared",
    href: "#shared",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
        <use href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Share" xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Share" />
      </svg>
    ),
  },
  {
    label: "Workspaces",
    href: "#workspaces",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
        <use href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#UsersThree" xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#UsersThree" />
      </svg>
    ),
    trailing: (
      <div className="flex items-center gap-1 text-slate-300">
        <span className="text-lg leading-none">+</span>
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
          <path d="M7.293 14.707a1 1 0 0 1 0-1.414L10.586 10 7.293 6.707a1 1 0 0 1 1.414-1.414l4 4a1 1 0 0 1 0 1.414l-4 4a1 1 0 0 1-1.414 0z" />
        </svg>
      </div>
    ),
  },
];

const resourceItems: NavItem[] = [
  {
    label: "Templates and apps",
    href: "#templates",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
        <use href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#BookOpen" xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#BookOpen" />
      </svg>
    ),
  },
  {
    label: "Marketplace",
    href: "#marketplace",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
        <use href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#ShoppingBagOpen" xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#ShoppingBagOpen" />
      </svg>
    ),
  },
  {
    label: "Import",
    href: "#import",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
        <use href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#UploadSimple" xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#UploadSimple" />
      </svg>
    ),
  },
];

export default function Home() {
  const router = useRouter();
  const utils = api.useUtils();
  const [showModal, setShowModal] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [baseName, setBaseName] = useState("Untitled Base");

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ collapsed: boolean }>).detail;
      if (typeof detail?.collapsed === "boolean") {
        setIsCollapsed(detail.collapsed);
      }
    };
    window.addEventListener("sidebar-toggle", handler);
    return () => window.removeEventListener("sidebar-toggle", handler);
  }, []);

  const [hovering, setHovering] = useState(false);
  const expanded = hovering ? true : !isCollapsed;

  const { data: bases, isLoading } = api.base.getAll.useQuery();
  const { mutateAsync: createBase, isPending: isCreating } =
    api.base.create.useMutation({
      onSuccess: async () => {
        await utils.base.getAll.invalidate();
      },
    });

  const handleCreateBase = async () => {
    const trimmed = baseName.trim();
    if (!trimmed) return;
    await createBase({ name: trimmed });
    setShowModal(false);
  };

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  type BaseListItem = RouterOutputs["base"]["getAll"][number];

  const formatRelativeTime = (openedAt: Date) => {
    const now = new Date();
    const diffMs = Math.max(0, now.getTime() - openedAt.getTime());
    const sec = Math.floor(diffMs / 1000);
    const min = Math.floor(sec / 60);
    const hr = Math.floor(min / 60);
    const day = Math.floor(hr / 24);
    if (day >= 1) return `${day} day${day > 1 ? "s" : ""} ago`;
    if (hr >= 1) return `${hr} hour${hr > 1 ? "s" : ""} ago`;
    if (min >= 1) return `${min} minute${min > 1 ? "s" : ""} ago`;
    return "just now";
  };

  const renderBaseCard = (base: BaseListItem) => {
    const baseTitle = base.name?.trim() ? base.name : "Untitled Base";
    const openedAt = new Date(base.updatedAt ?? base.createdAt);
    const openedLabel = formatRelativeTime(openedAt);

    return (
      <button
        key={base.id}
        type="button"
        onClick={() => router.push(`/base/${base.id}`)}
        className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-5 text-left shadow-sm transition hover:border-slate-300 hover:shadow-md"
      >
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-600 text-base font-semibold text-white">
          {baseTitle.slice(0, 2).toUpperCase()}
        </div>
        <div className="flex flex-col">
          <span className="text-base font-semibold text-slate-900">
            {baseTitle}
          </span>
          <span className="text-xs text-slate-500">Opened {openedLabel}</span>
        </div>
      </button>
    );
  };

  const renderBaseRow = (base: BaseListItem) => {
    const baseTitle = base.name?.trim() ? base.name : "Untitled Base";
    const openedAt = new Date(base.updatedAt ?? base.createdAt);
    const openedLabel = formatRelativeTime(openedAt);

    return (
      <button
        key={base.id}
        type="button"
        onClick={() => router.push(`/base/${base.id}`)}
        className="grid w-full grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-4 py-2 text-left transition hover:bg-slate-50"
      >
        <span className="flex items-center gap-3 text-sm text-slate-700">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-purple-600 text-[11px] font-medium text-white">
            {baseTitle.slice(0, 2).toUpperCase()}
          </span>
          <span className="font-medium text-slate-900">{baseTitle}</span>
        </span>
        <span className="text-sm text-slate-500">Opened {openedLabel}</span>
        <span className="text-sm text-slate-500">My First Workspace</span>
      </button>
    );
  };

  const openCreateModal = () => {
    setBaseName("Untitled Base");
    setShowModal(true);
  };

  const grouped = useMemo(() => {
    const now = new Date();
    const list = [...(bases ?? [])].map((b) => ({
      base: b,
      openedAt: new Date(b.updatedAt ?? b.createdAt),
    }));
    list.sort((a, b) => b.openedAt.getTime() - a.openedAt.getTime());
    const today: BaseListItem[] = [];
    const past7: BaseListItem[] = [];
    const past30: BaseListItem[] = [];
    for (const item of list) {
      const openedDate = item.openedAt;
      const sameDay = openedDate.toDateString() === now.toDateString();
      const diffDays = Math.floor(
        (now.getTime() - openedDate.getTime()) / 86_400_000,
      );
      if (sameDay) {
        today.push(item.base);
      } else if (diffDays >= 1 && diffDays <= 7) {
        past7.push(item.base);
      } else {
        // Treat 8+ days (including >30) as 'Past 30 days' to ensure older items still render
        past30.push(item.base);
      }
    }
    return { today, past7, past30 };
  }, [bases]);

  return (
    <main className="flex min-h-[calc(100vh-64px)] bg-white">
      <aside
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
        className={`hidden flex-shrink-0 flex-col border-r border-slate-200 bg-white py-6 text-sm text-slate-600 shadow-sm transition-all duration-200 lg:flex ${
          expanded ? "w-64 px-4" : "w-16 px-2"
        }`}
      >
        <nav className="space-y-1">
          {navigationItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              title={item.label}
              className={`flex items-center justify-between rounded-lg px-3 py-2 transition ${
                item.active
                  ? "bg-slate-100 font-medium text-slate-900"
                  : "hover:bg-slate-100"
              }`}
            >
              <span
                className={`flex items-center gap-3 text-slate-700 ${
                  expanded ? "" : "justify-center"
                }`}
              >
                {item.icon}
                {expanded && <span>{item.label}</span>}
              </span>
              {expanded && item.trailing ? item.trailing : null}
            </Link>
          ))}
        </nav>

        <div className="mt-auto w-full space-y-3">
          <div className="h-px bg-slate-200" />
          <nav className="space-y-1 text-slate-700">
            {resourceItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                title={item.label}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 transition hover:bg-slate-100 ${
                  expanded ? "" : "justify-center"
                }`}
              >
                {item.icon}
                {expanded && <span>{item.label}</span>}
              </Link>
            ))}
          </nav>
          <button
            type="button"
            onClick={openCreateModal}
            className={`flex w-full items-center justify-center rounded-lg bg-blue-600 text-sm text-white transition hover:bg-blue-700 ${
              expanded ? "px-4 py-[3px]" : "px-0 py-[3px]"
            }`}
          >
            <span className="text-3xl leading-none">+</span>
            {expanded && (
              <span className="ml-3 text-base">Create</span>
            )}
          </button>
        </div>
      </aside>

      <section className="flex-1 px-4 py-10 sm:px-8 lg:px-12">

        <div className="space-y-8">
          <div>
            <h1 className="mb-4 text-2xl font-semibold text-slate-900">Home</h1>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <div
                  tabIndex={0}
                  role="button"
                  aria-label="Create a base with AI"
                  className="h-full cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                >
                  <div className="flex items-center">
                    <svg width="20" height="20" viewBox="0 0 16 16" className="flex-none icon" style={{ shapeRendering: "geometricPrecision" }}>
                      <use
                        fill="rgb(221, 4, 168)"
                        href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Omni"
                        xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Omni"
                      />
                    </svg>
                    <h2 className="ml-3 text-[15px] font-semibold leading-6 text-slate-900">Start with Omni</h2>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-500">Use AI to build a custom app tailored to your workflow</p>
                </div>
              </div>

              <div>
                <div
                  tabIndex={0}
                  role="button"
                  aria-label="Create a base with templates"
                  className="h-full cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                >
                  <div className="flex items-center">
                    <svg width="20" height="20" viewBox="0 0 16 16" className="flex-none icon" style={{ shapeRendering: "geometricPrecision" }}>
                      <use
                        fill="rgb(99, 73, 141)"
                        href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#GridFour"
                        xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#GridFour"
                      />
                    </svg>
                    <h2 className="ml-3 text-[15px] font-semibold leading-6 text-slate-900">Start with templates</h2>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-500">Select a template to get started and customize as you go.</p>
                </div>
              </div>

              <div>
                <div
                  tabIndex={0}
                  role="button"
                  aria-label="Create a base from upload"
                  className="h-full cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                >
                  <div className="flex items-center">
                    <svg width="20" height="20" viewBox="0 0 16 16" className="flex-none icon" style={{ shapeRendering: "geometricPrecision" }}>
                      <use
                        fill="rgb(13, 127, 120)"
                        href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#ArrowUp"
                        xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#ArrowUp"
                      />
                    </svg>
                    <h2 className="ml-3 text-[15px] font-semibold leading-6 text-slate-900">Quickly upload</h2>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-500">Easily migrate your existing projects in just a few minutes.</p>
                </div>
              </div>

              <div>
                <div
                  tabIndex={0}
                  role="button"
                  aria-label="Create Base from scratch"
                  className="h-full cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                >
                  <div className="flex items-center">
                    <svg width="20" height="20" viewBox="0 0 16 16" className="flex-none icon" style={{ shapeRendering: "geometricPrecision" }}>
                      <use
                        fill="rgb(59, 102, 163)"
                        href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Table"
                        xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#Table"
                      />
                    </svg>
                    <h2 className="ml-3 text-[15px] font-semibold leading-6 text-slate-900">Build an app on your own</h2>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-500">Start with a blank app and build your ideal workflow.</p>
                </div>
              </div>
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                className="flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-slate-800"
              >
                <span>Opened anytime</span>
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
              <div className="flex items-center gap-2 text-slate-400">
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                    viewMode === "list"
                      ? "border-slate-300 bg-white text-slate-700"
                      : "border-transparent hover:border-slate-200 hover:bg-slate-50"
                  }`}
                  aria-label="List view"
                >
                  <svg width={20} height={20} viewBox="0 0 16 16" className="flex-none icon" style={{ shapeRendering: "geometricPrecision" }}>
                    <use fill="currentColor" href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#List" xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#List" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                    viewMode === "grid"
                      ? "border-slate-300 bg-white text-slate-700"
                      : "border-transparent hover:border-slate-200 hover:bg-slate-50"
                  }`}
                  aria-label="Grid view"
                >
                  <svg width={20} height={20} viewBox="0 0 16 16" className="flex-none icon" style={{ shapeRendering: "geometricPrecision" }}>
                    <use fill="currentColor" href="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#GridFour" xlinkHref="/icons/icon_definitions.svg?v=05713843be5cdcdcd897e00de0785cfe#GridFour" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="mt-4">
              {isLoading ? (
                <p className="text-sm text-slate-500">Loading your bases…</p>
              ) : !bases || bases.length === 0 ? (
                <p className="text-sm text-slate-500">No bases yet.</p>
              ) : viewMode === "grid" ? (
                <div className="space-y-8">
                  {grouped.today.length > 0 && (
                    <div>
                      <div className="mb-3 text-sm font-medium text-slate-500">Today</div>
                      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {grouped.today.map((base) => renderBaseCard(base))}
                      </div>
                    </div>
                  )}
                  {grouped.past7.length > 0 && (
                    <div>
                      <div className="mb-3 text-sm font-medium text-slate-500">Past 7 days</div>
                      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {grouped.past7.map((base) => renderBaseCard(base))}
                      </div>
                    </div>
                  )}
                  {grouped.past30.length > 0 && (
                    <div>
                      <div className="mb-3 text-sm font-medium text-slate-500">Past 30 days</div>
                      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {grouped.past30.map((base) => renderBaseCard(base))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 py-2 text-[13px] font-medium text-slate-500">
                    <span>Name</span>
                    <span>Last opened</span>
                    <span>Workspace</span>
                  </div>
                  <div className="h-px bg-slate-200" />
                  <div className="divide-y divide-slate-200">
                    {[...(bases ?? [])]
                      .sort((a, b) => {
                        const aTime = new Date(a.updatedAt ?? a.createdAt).getTime();
                        const bTime = new Date(b.updatedAt ?? b.createdAt).getTime();
                        return bTime - aTime;
                      })
                      .map((base) => renderBaseRow(base))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {showModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 backdrop-blur">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">
              Create a new base
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Give your base a memorable name.
            </p>
            <form
              className="mt-6 space-y-4"
              onSubmit={async (event) => {
                event.preventDefault();
                if (isCreating) return;
                await handleCreateBase();
              }}
            >
              <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
                Base name
                <input
                  value={baseName}
                  onChange={(event) => setBaseName(event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:ring-2 focus:ring-slate-200 focus:outline-none"
                  placeholder="Untitled Base"
                  autoFocus
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  Create base
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  );
}
