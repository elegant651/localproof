import Link from "next/link";
import { notFound } from "next/navigation";
import { getBusiness } from "@/lib/businesses";
import { BookingForm } from "@/components/booking-form";
import { getLang } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/dict";
import { areaName, categoryName } from "@/lib/format";

export default async function BookingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lang = await getLang();
  const business = await getBusiness(id, lang);
  if (!business) notFound();

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link
        href={`/business/${business.id}`}
        className="text-sm font-semibold text-teal-700 hover:underline"
      >
        ← {business.name}
      </Link>
      <h1 className="mt-2 text-2xl font-bold">{t(lang, "booking.title")}</h1>
      <p className="mt-1 text-sm text-slate-600">
        {categoryName(business.category, lang)} ·{" "}
        {areaName(business.area, lang)}
      </p>
      <div className="mt-6">
        {business.attributes.reservationAvailable ? (
          <BookingForm business={business} />
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            {t(lang, "booking.walkinOnly")}
          </div>
        )}
      </div>
    </div>
  );
}
