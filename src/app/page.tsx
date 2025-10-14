"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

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
          d="M2.25 12l1.5 0m0 0L12 3l8.25 9m-16.5 0V20.25A1.75 1.75 0 0 0 5.5 22h13a1.75 1.75 0 0 0 1.75-1.75V12m-14.75 0V6.75L12 3l6.25 3.75V12"
        />
      </svg>
    ),
  },
  {
    label: "Starred",
    href: "#starred",
    icon: (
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
          d="M12 3.75l2.184 4.424 4.89.711-3.537 3.447.835 4.868L12 15.84l-4.372 2.31.835-4.868-3.537-3.447 4.89-.711L12 3.75z"
        />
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
          d="M15.75 8.25a3 3 0 1 1 0 5.5m-7.5-8.5a3 3 0 1 0 0 5.5m7.5 0v3.5a2.75 2.75 0 0 1-2.75 2.75h-3.5A2.75 2.75 0 0 1 7.5 14.75v-3.5"
        />
      </svg>
    ),
  },
  {
    label: "Workspaces",
    href: "#workspaces",
    icon: (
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
          d="M4.5 9.75a3.75 3.75 0 1 0 7.5 0 3.75 3.75 0 0 0-7.5 0zm7.5 9.75v-.75a4.5 4.5 0 0 0-9 0v.75m13.5-10.5a3 3 0 1 1 6 0 3 3 0 0 1-6 0zm3 10.5h3.75m-3.75-2.25H21"
        />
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
          d="M4.5 5.75h15M4.5 12h15M9 18.25h10.5"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M6 18.25h.01M6 12h.01M6 5.75h.01"
        />
      </svg>
    ),
  },
  {
    label: "Marketplace",
    href: "#marketplace",
    icon: (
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
          d="M3 5.75h18l-1.5 12a2 2 0 0 1-2 1.75H6.5a2 2 0 0 1-2-1.75L3 5.75z"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M8 5.75V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1.75"
        />
      </svg>
    ),
  },
  {
    label: "Import",
    href: "#import",
    icon: (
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
          d="M12 3v14.25m0 0 4.25-4.25M12 17.25 7.75 13M4.5 19.5h15"
        />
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

  const renderBaseCard = (base: BaseListItem) => {
    const baseTitle = base.name?.trim() ? base.name : "Untitled Base";
    const openedLabel = new Date(
      base.updatedAt ?? base.createdAt,
    ).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });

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
    const openedLabel = new Date(
      base.updatedAt ?? base.createdAt,
    ).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });

    return (
      <button
        key={base.id}
        type="button"
        onClick={() => router.push(`/base/${base.id}`)}
        className="grid w-full grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-4 px-6 py-4 text-left transition hover:bg-slate-50"
      >
        <span className="flex items-center gap-3 text-sm text-slate-700">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-600 text-sm font-semibold text-white">
            {baseTitle.slice(0, 2).toUpperCase()}
          </span>
          <span className="font-medium text-slate-900">{baseTitle}</span>
        </span>
        <span className="text-sm text-slate-500">Opened {openedLabel}</span>
        <span className="text-sm text-slate-400">My First Workspace</span>
      </button>
    );
  };

  const openCreateModal = () => {
    setBaseName("Untitled Base");
    setShowModal(true);
  };

  return (
    <main className="flex min-h-[calc(100vh-64px)] bg-slate-100">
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
            className={`flex w-full items-center justify-center rounded-lg bg-blue-600 text-sm font-semibold text-white transition hover:bg-blue-700 ${
              expanded ? "px-4 py-[4px]" : "px-0 py-[4px]"
            }`}
          >
            <span className="text-3xl leading-none">+</span>
            {expanded && (
              <span className="ml-3 text-base font-semibold">Create</span>
            )}
          </button>
        </div>
      </aside>

      <section className="flex-1 px-4 py-10 sm:px-8 lg:px-12">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Home</h1>
        </header>

        <div className="space-y-8">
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
                  <svg
                    viewBox="0 0 20 20"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  >
                    <path d="M4 6h12M4 10h12M4 14h12" />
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
                  <svg
                    viewBox="0 0 20 20"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  >
                    <path d="M4 4h5v5H4zM11 4h5v5h-5zM4 11h5v5H4zM11 11h5v5h-5z" />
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
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {bases.map((base) => renderBaseCard(base))}
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 px-6 py-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    <span>Name</span>
                    <span>Last opened</span>
                    <span>Workspace</span>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {bases.map((base) => renderBaseRow(base))}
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
