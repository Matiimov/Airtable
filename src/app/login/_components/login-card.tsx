"use client";

import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";

export function LoginCard() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/";
  return (
    <div className="w-full max-w-[420px] space-y-6">
      <h1 className="text-4xl font-normal tracking-tight text-slate-900">
        Sign in to Airtable
      </h1>
      <div className="space-y-2">
        <div className="space-y-1">
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">Email</label>
          <input
            id="email"
            type="email"
            placeholder="Email address"
            readOnly
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
          />
        </div>
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="w-full rounded-lg bg-[#6B8AFB] px-3.5 py-2.5 text-[15px] font-semibold text-white opacity-90"
        >
          Continue
        </button>
      </div>
      <div className="text-center text-sm text-slate-500">or</div>
      <div className="space-y-2">
        <button
          type="button"
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] font-medium text-slate-700"
        >
          <span>Sign in with <span className="font-semibold">Single Sign On</span></span>
        </button>
        <button
          type="button"
          onClick={() => {
            void signIn("google", { callbackUrl, prompt: "select_account" });
          }}
          className="flex w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] font-medium text-slate-700"
        >
          <div className="css-wenr2e" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 18 18">
              <path d="M17.64,9.20454545 C17.64,8.56636364 17.5827273,7.95272727 17.4763636,7.36363636 L9,7.36363636 L9,10.845 L13.8436364,10.845 C13.635,11.97 13.0009091,12.9231818 12.0477273,13.5613636 L12.0477273,15.8195455 L14.9563636,15.8195455 C16.6581818,14.2527273 17.64,11.9454545 17.64,9.20454545 L17.64,9.20454545 Z" fill="#4285F4"></path>
              <path d="M9,18 C11.43,18 13.4672727,17.1940909 14.9563636,15.8195455 L12.0477273,13.5613636 C11.2418182,14.1013636 10.2109091,14.4204545 9,14.4204545 C6.65590909,14.4204545 4.67181818,12.8372727 3.96409091,10.71 L0.957272727,10.71 L0.957272727,13.0418182 C2.43818182,15.9831818 5.48181818,18 9,18 L9,18 Z" fill="#34A853"></path>
              <path d="M3.96409091,10.71 C3.78409091,10.17 3.68181818,9.59318182 3.68181818,9 C3.68181818,8.40681818 3.78409091,7.83 3.96409091,7.29 L3.96409091,4.95818182 L0.957272727,4.95818182 C0.347727273,6.17318182 0,7.54772727 0,9 C0,10.4522727 0.347727273,11.8268182 0.957272727,13.0418182 L3.96409091,10.71 L3.96409091,10.71 Z" fill="#FBBC05"></path>
              <path d="M9,3.57954545 C10.3213636,3.57954545 11.5077273,4.03363636 12.4404545,4.92545455 L15.0218182,2.34409091 C13.4631818,0.891818182 11.4259091,0 9,0 C5.48181818,0 2.43818182,2.01681818 0.957272727,4.95818182 L3.96409091,7.29 C4.67181818,5.16272727 6.65590909,3.57954545 9,3.57954545 L9,3.57954545 Z" fill="#EA4335"></path>
            </svg>
          </div>
          <span>Continue with <span className="font-semibold">Google</span></span>
        </button>
        <button
          type="button"
          className="flex w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] font-medium text-slate-700"
        >
          <div className="css-wenr2e" aria-hidden="true">
            <svg width="16" height="16" viewBox="19 19 18 18" fill="none">
              <g id="White-Logo-Square-" stroke="none" strokeWidth="1" fill="none" fillRule="evenodd">
                <path d="M28.2226562,20.3846154 C29.0546875,20.3846154 30.0976562,19.8048315 30.71875,19.0317864 C31.28125,18.3312142 31.6914062,17.352829 31.6914062,16.3744437 C31.6914062,16.2415766 31.6796875,16.1087095 31.65625,16 C30.7304687,16.0362365 29.6171875,16.640178 28.9492187,17.4494596 C28.421875,18.06548 27.9414062,19.0317864 27.9414062,20.0222505 C27.9414062,20.1671964 27.9648438,20.3121424 27.9765625,20.3604577 C28.0351562,20.3725366 28.1289062,20.3846154 28.2226562,20.3846154 Z M25.2929688,35 C26.4296875,35 26.9335938,34.214876 28.3515625,34.214876 C29.7929688,34.214876 30.109375,34.9758423 31.375,34.9758423 C32.6171875,34.9758423 33.4492188,33.792117 34.234375,32.6325493 C35.1132812,31.3038779 35.4765625,29.9993643 35.5,29.9389701 C35.4179688,29.9148125 33.0390625,28.9122695 33.0390625,26.0979021 C33.0390625,23.6579784 34.9140625,22.5588048 35.0195312,22.474253 C33.7773438,20.6382708 31.890625,20.5899555 31.375,20.5899555 C29.9804688,20.5899555 28.84375,21.4596313 28.1289062,21.4596313 C27.3554688,21.4596313 26.3359375,20.6382708 25.1289062,20.6382708 C22.8320312,20.6382708 20.5,22.5950413 20.5,26.2911634 C20.5,28.5861411 21.3671875,31.013986 22.4335938,32.5842339 C23.3476562,33.9129053 24.1445312,35 25.2929688,35 Z" id="" fill="#000" fillRule="nonzero"></path>
              </g>
            </svg>
          </div>
          <span>Continue with <span className="font-semibold">Apple ID</span></span>
        </button>
      </div>
      <div className="text-left text-sm text-slate-600">
        New to Airtable? <a href="#" className="font-semibold text-blue-600 underline">Create an account</a> instead
      </div>
    </div>
  );
}
