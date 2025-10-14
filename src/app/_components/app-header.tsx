"use client";

import Image from "next/image";
import { signOut } from "next-auth/react";
import { usePathname } from "next/navigation";
import { useState } from "react";

type AppHeaderProps = {
  email: string | null;
  name: string | null;
};

export function AppHeader({ email, name }: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();

  if (!email || pathname === "/login" || pathname.startsWith("/base/")) {
    return null;
  }

  const toggleSidebar = () => {
    const next = !collapsed;
    setCollapsed(next);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("sidebar-toggle", { detail: { collapsed: next } }),
      );
    }
  };

  return (
    <header className="border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex w-full items-center gap-4 px-6 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleSidebar}
            className={`flex h-10 w-10 items-center justify-center rounded-full border transition hover:border-slate-300 hover:bg-slate-100 ${
              collapsed ? "border-blue-500 bg-blue-50" : "border-transparent"
            }`}
            aria-label="Toggle navigation"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 text-slate-700"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 7h16M4 12h16M4 17h16"
              />
            </svg>
          </button>
          <Image
            src="/logo.png"
            alt="Airtable logo"
            width={32}
            height={32}
            className="h-8 w-8"
          />
          <span className="text-lg font-semibold tracking-tight text-slate-900">
            Airtable
          </span>
        </div>

        <div className="hidden flex-1 items-center justify-center px-6 md:flex">
          <button
            type="button"
            className="flex w-full max-w-xl items-center gap-3 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm text-slate-500 shadow-sm transition hover:border-slate-300 hover:text-slate-700 focus-visible:border-blue-500 focus-visible:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m21 21-4.35-4.35M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15z"
              />
            </svg>
            <span className="flex-1 text-left font-medium">Search…</span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-400">
              ⌘ K
            </span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            className="flex items-center gap-2 rounded-full border border-transparent px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-slate-200 hover:bg-slate-50 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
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
            <span className="hidden md:inline">Help</span>
          </button>

          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-transparent text-slate-600 transition hover:border-slate-200 hover:bg-slate-50 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
            aria-label="Notifications"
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
              onClick={() => setMenuOpen((open) => !open)}
              className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-sm font-semibold text-white shadow-sm transition hover:brightness-105"
            >
              {name
                ? name.charAt(0).toUpperCase()
                : email.charAt(0).toUpperCase()}
            </button>
            {menuOpen ? (
              <div className="absolute right-0 mt-3 w-56 rounded-xl border border-slate-200 bg-white py-3 text-sm shadow-lg">
                <div className="px-4 pb-3">
                  <p className="text-base font-semibold text-slate-900">
                    {name ?? "Account"}
                  </p>
                  <p className="truncate text-xs text-slate-500">{email}</p>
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
        </div>
      </div>
    </header>
  );
}
