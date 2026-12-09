import Link from "next/link";
import { AREAS } from "@/lib/constants";
import { listBusinesses } from "@/lib/businesses";
import { SearchHero } from "@/components/search-hero";
import { BusinessCard } from "@/components/business-card";
import { getLang } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/dict";
import { areaName, categoryName } from "@/lib/format";

export default async function Home() {
  const lang = await getLang();
  const featured = (await listBusinesses({ language: lang })).slice(0, 3);
  return (
    <div>
      <section className="border-b border-slate-200 bg-teal-950 text-white">
        <div className="mx-auto max-w-6xl px-6 py-14">
          <p className="text-sm font-semibold tracking-wide text-teal-200">
            Busan, South Korea
          </p>
          <h1 className="mt-3 max-w-2xl text-4xl font-bold leading-tight">
            {t(lang, "hero.title")}
          </h1>
          <p className="mt-3 max-w-xl text-teal-100">
            {t(lang, "hero.subtitle")}
          </p>
          <div className="mt-6 max-w-2xl">
            <SearchHero />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-bold">{t(lang, "areas.title")}</h2>
          <Link href="/search" className="text-sm font-semibold text-teal-700">
            {t(lang, "areas.aiSearch")}
          </Link>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {AREAS.map((area) => (
            <Link
              key={area.slug}
              href={`/search?area=${area.slug}`}
              className="rounded-xl border border-slate-200 p-5 transition-colors hover:border-teal-600"
            >
              <p className="font-bold">{areaName(area.slug, lang)}</p>
              <p className="mt-1 text-sm text-slate-600">
                {area.categories
                  .map((c) => categoryName(c, lang))
                  .join(" · ")}
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-10">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-bold">{t(lang, "featured.title")}</h2>
          <Link href="/search" className="text-sm font-semibold text-teal-700">
            {t(lang, "featured.seeAll")}
          </Link>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {featured.map((b) => (
            <BusinessCard key={b.id} business={b} lang={lang} />
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-14">
        <h2 className="text-xl font-bold">{t(lang, "how.title")}</h2>
        <ol className="mt-4 space-y-3">
          <li className="rounded-xl border border-slate-200 p-4">
            <span className="font-bold">{t(lang, "how.1t")}</span>{" "}
            <span className="text-slate-600">{t(lang, "how.1d")}</span>
          </li>
          <li className="rounded-xl border border-slate-200 p-4">
            <span className="font-bold">{t(lang, "how.2t")}</span>{" "}
            <span className="text-slate-600">{t(lang, "how.2d")}</span>
          </li>
          <li className="rounded-xl border border-slate-200 p-4">
            <span className="font-bold">{t(lang, "how.3t")}</span>{" "}
            <span className="text-slate-600">{t(lang, "how.3d")}</span>
          </li>
        </ol>
      </section>
    </div>
  );
}
