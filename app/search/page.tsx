import { Suspense } from "react";
import { searchBusinesses } from "@/lib/businesses";
import { BusinessCard } from "@/components/business-card";
import { SearchFilters } from "@/components/search-filters";
import { AiChat } from "@/components/ai-chat";
import { getLang } from "@/lib/i18n/server";
import { fmt, t } from "@/lib/i18n/dict";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    area?: string;
    category?: string;
    q?: string;
    english_menu?: string;
    foreign_card?: string;
  }>;
}) {
  const lang = await getLang();
  const sp = await searchParams;
  const results = await searchBusinesses({
    query: sp.q,
    area: sp.area,
    category: sp.category,
    englishMenu: sp.english_menu === "true" || undefined,
    foreignCard: sp.foreign_card === "true" || undefined,
    language: lang,
  });

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <h1 className="text-2xl font-bold">{t(lang, "search.title")}</h1>
      <p className="mt-2 text-slate-600">{t(lang, "search.subtitle")}</p>

      <div className="mt-6">
        <AiChat initialQuery={sp.q ?? ""} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[280px_1fr]">
        <div>
          <Suspense>
            <SearchFilters />
          </Suspense>
        </div>
        <div>
          <p className="text-sm text-slate-600">
            {results.length === 1
              ? t(lang, "results.onePlace")
              : fmt(t(lang, "results.places"), { n: String(results.length) })}
            {sp.q ? (
              <>
                {" "}
                {t(lang, "results.for")}{" "}
                <span className="font-semibold">“{sp.q}”</span>
              </>
            ) : (
              ""
            )}
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {results.slice(0, 12).map((r) => (
              <BusinessCard
                key={r.business.id}
                business={r.business}
                lang={lang}
                reason={
                  r.reasons.length > 0
                    ? `Recommended because ${r.reasons.join(" ").charAt(0).toLowerCase()}${r.reasons.join(" ").slice(1)}`
                    : undefined
                }
              />
            ))}
          </div>
          {results.length === 0 && (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              {t(lang, "results.empty")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
