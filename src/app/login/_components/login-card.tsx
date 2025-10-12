"use client";

import { signIn } from "next-auth/react";

export function LoginCard() {
  return (
    <div className="w-full max-w-md space-y-10">
      <h1 className="text-4xl font-semibold tracking-tight text-slate-900">
        Sign in to Airtable
      </h1>
      <button
        type="button"
        onClick={() => {
          void signIn("google", {
            callbackUrl: "/",
            prompt: "select_account",
          });
        }}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-base font-medium text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring focus-visible:ring-slate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
      >
        <span>Sign in with Google</span>
      </button>
    </div>
  );
}
