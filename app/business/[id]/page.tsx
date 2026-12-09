import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, Phone, Clock, ShieldCheck, ShieldAlert } from "lucide-react";
import { getBusiness } from "@/lib/businesses";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getLang } from "@/lib/i18n/server";
import { fmt, t } from "@/lib/i18n/dict";
import {
  areaName,
  categoryName,
  formatKrw,
  formatPriceRange,
  triStateLabel,
} from "@/lib/format";

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 py-2 text-sm last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

export default async function BusinessDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lang = await getLang();
  const business = await getBusiness(id, lang);
  if (!business) notFound();
  const a = business.attributes;
  const verified = business.verificationStatus === "VERIFIED";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": business.id,
    name: business.name,
    description: business.description,
    address: business.address,
    telephone: business.phone,
    image: business.imageUrl,
    priceRange: `${a.priceMin ?? "?"}-${a.priceMax ?? "?"} KRW`,
    openingHours: a.businessHours,
    servesCuisine: business.category,
    menu: business.menus.map((m) => ({
      "@type": "MenuItem",
      name: m.nameEn ?? m.name,
      offers: { "@type": "Offer", price: m.price, priceCurrency: m.currency },
    })),
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div>
          {business.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={business.imageUrl}
              alt={business.name}
              className="aspect-video w-full rounded-xl object-cover"
            />
          ) : (
            <div className="aspect-video w-full rounded-xl bg-teal-950" />
          )}
          <div className="mt-4 flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-teal-700">
                {categoryName(business.category, lang)} ·{" "}
                {areaName(business.area, lang)}
              </p>
              <h1 className="mt-1 text-3xl font-bold">{business.name}</h1>
              {business.nameKo && (
                <p className="mt-1 text-slate-500">{business.nameKo}</p>
              )}
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                verified
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {verified ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              {verified
                ? t(lang, "card.verified")
                : t(lang, "card.unverified")}
            </span>
          </div>
          <p className="mt-4 text-slate-700">{business.description}</p>

          <div className="mt-6 space-y-2 text-sm text-slate-600">
            <p className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-slate-400" /> {business.address}
            </p>
            {business.phone && (
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-slate-400" /> {business.phone}
              </p>
            )}
            {a.businessHours && (
              <p className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-400" /> {a.businessHours}
                {a.closedDays && a.closedDays !== "None"
                  ? ` · Closed ${a.closedDays}`
                  : ""}
              </p>
            )}
          </div>

          {business.menus.length > 0 && (
            <div className="mt-8">
              <h2 className="text-lg font-bold">
                {t(lang, "detail.menuTitle")}
              </h2>
              <div className="mt-2 overflow-hidden rounded-xl border border-slate-200">
                {business.menus.map((m, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between border-b border-slate-100 bg-white px-4 py-3 text-sm last:border-0"
                  >
                    <span>
                      <span className="font-medium">
                        {m.nameEn ?? m.name}
                      </span>{" "}
                      {m.nameEn && (
                        <span className="text-slate-500">{m.name}</span>
                      )}
                    </span>
                    <span className="font-semibold">
                      {formatKrw(m.price)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-8">
            <h2 className="text-lg font-bold">
              {t(lang, "detail.sourcesTitle")}
            </h2>
            <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white px-4 py-2">
              {business.sources.length === 0 && (
                <p className="py-2 text-sm text-slate-500">
                  {t(lang, "detail.noSources")}
                </p>
              )}
              {business.sources.map((s, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm last:border-0"
                >
                  <span className="font-medium">{s.fieldName}</span>
                  <span className="text-slate-500">
                    {s.sourceType} · {s.verificationStatus}
                    {s.verifiedAt ? ` · ${s.verifiedAt.slice(0, 10)}` : ""}
                  </span>
                </div>
              ))}
            </div>
            {business.lastVerifiedAt && (
              <p className="mt-2 text-xs text-slate-500">
                {fmt(t(lang, "detail.lastVerified"), {
                  d: business.lastVerifiedAt.slice(0, 10),
                })}
              </p>
            )}
          </div>
        </div>

        <div className="lg:pt-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:sticky lg:top-6">
            <p className="text-lg font-bold">
              {formatPriceRange(a.priceMin, a.priceMax)}
            </p>
            <p className="text-xs text-slate-500">
              {t(lang, "detail.priceCaption")}
            </p>
            <div className="mt-3">
              <FactRow
                label={t(lang, "fact.englishMenu")}
                value={triStateLabel(a.englishMenu, lang)}
              />
              <FactRow
                label={t(lang, "fact.intlCards")}
                value={triStateLabel(a.foreignCard, lang)}
              />
              <FactRow
                label={t(lang, "fact.taxRefund")}
                value={triStateLabel(a.taxRefund, lang)}
              />
              <FactRow
                label={t(lang, "fact.languages")}
                value={
                  a.supportedLanguages.length > 0
                    ? a.supportedLanguages.join(", ").toUpperCase()
                    : t(lang, "fact.unknown")
                }
              />
              <FactRow
                label={t(lang, "fact.reservations")}
                value={
                  a.reservationAvailable
                    ? t(lang, "fact.available")
                    : t(lang, "fact.walkin")
                }
              />
            </div>
            <div className="mt-4 space-y-2">
              {a.reservationAvailable ? (
                <Link
                  href={`/booking/${business.id}`}
                  className={cn(buttonVariants(), "w-full")}
                >
                  {t(lang, "cta.book")}
                </Link>
              ) : (
                <span
                  className={cn(buttonVariants(), "w-full opacity-50")}
                  aria-disabled="true"
                >
                  {t(lang, "cta.walkinOnly")}
                </span>
              )}
              <Link
                href={`/search?q=${encodeURIComponent(`Tell me about ${business.name}`)}`}
                className={cn(buttonVariants({ variant: "outline" }), "w-full")}
              >
                {t(lang, "cta.askAi")}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
