"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/lang-provider";

export default function MerchantLoginPage() {
  const router = useRouter();
  const t = useT();
  const [code, setCode] = useState("");

  return (
    <div className="mx-auto max-w-md px-6 py-14">
      <h1 className="text-2xl font-bold">{t("mlogin.title")}</h1>
      <p className="mt-2 text-sm text-slate-600">{t("mlogin.subtitle")}</p>
      <form
        className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!code.trim()) return;
          try {
            localStorage.setItem("localproof:merchant", "demo");
          } catch {
            // ignore
          }
          router.push("/merchant");
        }}
      >
        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {t("mlogin.code")}
          </span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="demo"
            className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-teal-600 focus:outline-none"
          />
        </label>
        <Button type="submit" className="w-full">
          {t("mlogin.submit")}
        </Button>
      </form>
    </div>
  );
}
