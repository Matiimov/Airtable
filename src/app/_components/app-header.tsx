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
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  if (
    !email ||
    pathname === "/login" ||
    pathname.startsWith("/base/")
  ) {
    return null;
  }

  return (
    <header className="border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex w-full items-center justify-between px-6 py-3">
        <div className="flex items-center gap-3">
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

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-sm font-semibold text-white shadow-sm transition hover:brightness-105"
          >
            {name ? name.charAt(0).toUpperCase() : email.charAt(0).toUpperCase()}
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
      </div>
    </header>
  );
}
