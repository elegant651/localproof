import Link from "next/link";
import { PaymentFlow } from "@/components/payment-flow";
import { getLang } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/dict";

export default async function PaymentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lang = await getLang();
  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <Link
        href="/my-trips"
        className="text-sm font-semibold text-teal-700 hover:underline"
      >
        {t(lang, "pay.backTrips")}
      </Link>
      <h1 className="mt-2 text-2xl font-bold">{t(lang, "pay.title")}</h1>
      <p className="mt-1 text-sm text-slate-600">{t(lang, "pay.subtitle")}</p>
      <div className="mt-6">
        <PaymentFlow bookingId={id} />
      </div>
    </div>
  );
}
