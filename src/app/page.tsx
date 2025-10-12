"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { api } from "@/trpc/react";

const sidebarSections = [
  {
    heading: "Navigation",
    items: [
      { label: "Home", href: "/", active: true },
      { label: "Starred", href: "#starred" },
      { label: "Shared", href: "#shared" },
      { label: "Workspaces", href: "#workspaces" },
    ],
  },
  {
    heading: "Resources",
    items: [
      { label: "Templates and apps", href: "#templates" },
      { label: "Marketplace", href: "#marketplace" },
      { label: "Import", href: "#import" },
    ],
  },
];

export default function Home() {
  const router = useRouter();
  const utils = api.useUtils();
  const [showModal, setShowModal] = useState(false);
  const [baseName, setBaseName] = useState("Untitled Base");

  const { data: bases, isLoading } = api.base.getAll.useQuery();
  const {
    mutateAsync: createBase,
    isPending: isCreating,
  } = api.base.create.useMutation({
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

  const openCreateModal = () => {
    setBaseName("Untitled Base");
    setShowModal(true);
  };

  return (
    <main className="flex min-h-[calc(100vh-64px)] bg-slate-100">
      <aside className="hidden w-64 flex-shrink-0 flex-col border-r border-slate-200 bg-white/80 px-4 py-6 text-sm text-slate-600 shadow-sm lg:flex">
        <div className="space-y-6">
          {sidebarSections.map((section) => (
            <div key={section.heading} className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                {section.heading}
              </p>
              <nav className="space-y-1">
                {section.items.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`block rounded-lg px-3 py-2 transition ${
                      item.active
                        ? "bg-slate-100 font-medium text-slate-900"
                        : "hover:bg-slate-100"
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="mt-auto flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          + Create
        </button>
      </aside>

      <section className="flex-1 px-4 py-10 sm:px-8 lg:px-12">
        <div className="mb-8 flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-900/5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Home</h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage your bases and jump back into your workspace.
            </p>
          </div>
        </div>

        <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
          {isLoading ? (
            <p className="text-sm text-slate-500">Loading your bases…</p>
          ) : !bases || bases.length === 0 ? (
            <p className="text-sm text-slate-500">No bases yet.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {bases.map((base) => (
                <button
                  key={base.id}
                  type="button"
                  onClick={() => router.push(`/base/${base.id}`)}
                  className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-slate-300 hover:shadow-md"
                >
                  <span className="text-base font-semibold text-slate-900">
                    {base.name}
                  </span>
                  <span className="mt-2 text-xs text-slate-500">
                    Created{" "}
                    {new Date(base.createdAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </span>
                </button>
              ))}
            </div>
          )}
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
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-200"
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
