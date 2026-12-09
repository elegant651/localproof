"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/lang-provider";

export function SearchHero() {
  const router = useRouter();
  const t = useT();
  const [query, setQuery] = useState("");
  const suggestions = [t("chat.s1"), t("chat.s2"), t("chat.s3")];

  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const q = query.trim();
          router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
        }}
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("chat.placeholder")}
            className="h-11 w-full rounded-lg border border-teal-800 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none"
          />
        </div>
        <Button type="submit">{t("nav.search")}</Button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => router.push(`/search?q=${encodeURIComponent(s)}`)}
            className="rounded-full border border-teal-800 bg-teal-900 px-3 py-1 text-xs font-medium text-teal-100 hover:border-teal-600"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
