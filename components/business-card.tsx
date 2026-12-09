import Link from "next/link";
import { Check, Minus } from "lucide-react";
import type { Business } from "@/lib/types";
import { t, type Lang } from "@/lib/i18n/dict";
import { areaName, categoryName, formatPriceRange } from "@/lib/format";

function Fact({
  label,
  value,
  lang,
}: {
  label: string;
  value: boolean | null;
  lang: Lang;
}) {
  if (value === null)
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
        <Minus className="h-3 w-3" /> {label}: {t(lang, "card.unknown")}
      </span>
    );
  if (!value) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800">
      <Check className="h-3 w-3" /> {label}
    </span>
  );
}

export function BusinessCard({
  business,
  reason,
  lang = "en",
}: {
  business: Business;
  reason?: string;
  lang?: Lang;
}) {
  const a = business.attributes;
  return (
    <Link
      href={`/business/${business.id}`}
      className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md"
    >
      {business.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={business.imageUrl}
          alt={business.name}
          className="h-40 w-full object-cover"
          loading="lazy"
        />
      ) : (
        <div className="h-40 w-full bg-teal-950" />
      )}
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-bold leading-tight group-hover:text-teal-800">
              {business.name}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {categoryName(business.category, lang)} ·{" "}
              {areaName(business.area, lang)}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
              business.verificationStatus === "VERIFIED"
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {business.verificationStatus === "VERIFIED"
              ? t(lang, "card.verified")
              : t(lang, "card.unverified")}
          </span>
        </div>
        <p className="mt-2 line-clamp-2 text-sm text-slate-600">
          {business.shortDescription}
        </p>
        {reason && (
          <p className="mt-2 rounded-lg bg-teal-50 p-2 text-xs text-teal-900">
            {reason}
          </p>
        )}
        <p className="mt-2 text-sm font-semibold">
          {formatPriceRange(a.priceMin, a.priceMax)}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Fact
            label={t(lang, "card.englishMenu")}
            value={a.englishMenu}
            lang={lang}
          />
          <Fact
            label={t(lang, "card.intlCards")}
            value={a.foreignCard}
            lang={lang}
          />
          {a.reservationAvailable && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-xs font-medium text-white">
              {t(lang, "card.reservable")}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
