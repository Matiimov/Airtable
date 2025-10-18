import Image from "next/image";
import type { Metadata } from "next";

import { LoginCard } from "./_components/login-card";

export const metadata: Metadata = {
  title: "Sign in | Airtable Clone",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-6 py-16">
      <div className="grid w-full max-w-[1280px] items-center gap-24 md:grid-cols-[minmax(0,560px)_560px]">
        <section className="flex flex-col gap-12">
          <Image
            src="/login/logo.jpeg"
            alt="Airtable logo"
            width={48}
            height={48}
            priority
          />
          <LoginCard />
        </section>
        <aside className="hidden md:flex md:justify-end">
          <div className="group relative h-[660px] w-full max-w-[440px] overflow-hidden rounded-[44px] shadow-2xl ring-1 ring-slate-900/10 transition-transform duration-700 ease-out motion-safe:hover:scale-[1.025]">
            <Image
              src="/login/omni.jpeg"
              alt="Omni showcase"
              fill
              priority
              className="h-full w-full object-cover"
            />
          </div>
        </aside>
      </div>
    </main>
  );
}
