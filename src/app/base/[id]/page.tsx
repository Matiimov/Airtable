"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";

import { api } from "@/trpc/react";

const placeholderRows = [1, 2, 3];
const columnHeaders = [
  "#",
  "Name",
  "Notes",
  "Assignee",
  "Status",
  "Attachments",
  "Attachment Summary",
  "+",
];

export default function BasePage() {
  const router = useRouter();
  const params = useParams();
  const rawId = params?.id;
  const baseId = useMemo(
    () => (Array.isArray(rawId) ? rawId[0] : rawId),
    [rawId],
  );
  const [menuOpen, setMenuOpen] = useState(false);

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

  const ownerEmail = base?.user?.email ?? null;
  const ownerName = base?.user?.name ?? null;

  const userInitial = useMemo(() => {
    if (ownerName && ownerName.length > 0) {
      return ownerName.charAt(0).toUpperCase();
    }
    if (ownerEmail && ownerEmail.length > 0) {
      return ownerEmail.charAt(0).toUpperCase();
    }
    return "U";
  }, [ownerEmail, ownerName]);

  return (
    <main className="flex min-h-[calc(100vh-64px)] bg-slate-100">
      <aside className="flex w-24 flex-col justify-between border-r border-slate-200 bg-white py-6 shadow-sm">
        <div className="flex flex-col items-center gap-6">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 text-lg text-slate-700 transition hover:bg-slate-100"
            title="Back to Home"
          >
            ←
          </button>
        </div>
        <div className="relative flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 text-base font-semibold text-white shadow-sm transition hover:brightness-105"
            title={ownerEmail ?? "User menu"}
          >
            {userInitial}
          </button>
          {menuOpen ? (
            <div className="absolute bottom-14 right-0 w-56 rounded-xl border border-slate-200 bg-white py-3 text-sm shadow-lg">
              <div className="px-4 pb-3">
                <p className="text-base font-semibold text-slate-900">
                  {ownerName ?? "Account"}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {ownerEmail ?? "Unknown"}
                </p>
              </div>
              <div className="border-t border-slate-100" />
              <button
                type="button"
                className="flex w-full items-center justify-between px-4 py-2 text-left text-slate-600 transition hover:bg-slate-50"
              >
                <span>Account</span>
                <span className="text-[11px] text-slate-400">Coming soon</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void signOut({ callbackUrl: "/login" });
                }}
                className="flex w-full items-center justify-between px-4 py-2 text-left text-rose-600 transition hover:bg-rose-50"
              >
                <span>Log out</span>
              </button>
            </div>
          ) : null}
        </div>
      </aside>

      <section className="flex-1 space-y-6 px-6 py-8 sm:px-10">
        <header>
          <h1 className="text-2xl font-semibold text-slate-900">{baseName}</h1>
        </header>

        <div className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 sm:p-6">
          {isLoading ? (
            <p className="text-sm text-slate-500">Loading base data…</p>
          ) : isError || !base ? (
            <p className="text-sm text-rose-500">
              Unable to load this base. It may have been removed or you may not
            have access.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border-separate border-spacing-0 rounded-2xl text-sm">
              <thead>
                <tr>
                  {columnHeaders.map((header, index) => (
                    <th
                      key={header}
                      className={`border border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold text-slate-600 ${
                        index === 0
                          ? "rounded-tl-2xl"
                          : index === columnHeaders.length - 1
                            ? "rounded-tr-2xl text-center"
                            : ""
                      }`}
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {placeholderRows.map((rowNumber, index) => (
                  <tr
                    key={rowNumber}
                    className={index % 2 === 0 ? "bg-white" : "bg-slate-50/70"}
                  >
                    <td className="border border-slate-200 px-3 py-2 text-slate-500">
                      {rowNumber}
                    </td>
                    <td className="border border-slate-200 px-3 py-2"></td>
                    <td className="border border-slate-200 px-3 py-2"></td>
                    <td className="border border-slate-200 px-3 py-2"></td>
                    <td className="border border-slate-200 px-3 py-2"></td>
                    <td className="border border-slate-200 px-3 py-2"></td>
                    <td className="border border-slate-200 px-3 py-2"></td>
                    <td className="border border-slate-200 px-3 py-2 text-center text-slate-300">
                      +
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-50/70">
                  <td
                    className="border border-slate-200 px-3 py-3 text-center text-slate-400"
                    colSpan={columnHeaders.length}
                  >
                    + Add new row
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        </div>
      </section>
    </main>
  );
}
