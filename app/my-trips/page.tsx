"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Booking } from "@/lib/types";
import { BookingStatusBadge } from "@/components/status-badge";
import { fmt } from "@/lib/i18n/dict";
import { useT } from "@/components/lang-provider";

interface BookingWithBusiness extends Booking {
  businessName?: string;
}

export default function MyTripsPage() {
  const t = useT();
  const [bookings, setBookings] = useState<BookingWithBusiness[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const raw = localStorage.getItem("localproof:bookings");
        const ids: string[] = raw ? JSON.parse(raw) : [];
        if (ids.length === 0) {
          setBookings([]);
          return;
        }
        const res = await fetch(
          `/api/bookings?ids=${encodeURIComponent(ids.join(","))}`,
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Failed to load trips");
        const withNames: BookingWithBusiness[] = await Promise.all(
          data.bookings.map(async (b: Booking) => {
            try {
              const r = await fetch(`/api/businesses/${b.businessId}`);
              const d = await r.json();
              return { ...b, businessName: d.business?.name ?? b.businessId };
            } catch {
              return b;
            }
          }),
        );
        setBookings(withNames);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load trips");
      }
    };
    void load();
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <h1 className="text-2xl font-bold">{t("trips.title")}</h1>
      <p className="mt-2 text-sm text-slate-600">{t("trips.subtitle")}</p>
      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {bookings === null && !error && (
        <p className="mt-6 animate-pulse text-sm text-slate-500">
          {t("trips.loading")}
        </p>
      )}
      {bookings && bookings.length === 0 && (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center">
          <p className="text-sm text-slate-500">{t("trips.empty")}</p>
          <Link
            href="/search"
            className="mt-3 inline-block rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-700"
          >
            {t("trips.searchCta")}
          </Link>
        </div>
      )}
      <div className="mt-6 space-y-3">
        {(bookings ?? []).map((b) => (
          <div
            key={b.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
          >
            <div>
              <p className="font-bold">{b.businessName ?? b.businessId}</p>
              <p className="mt-0.5 text-sm text-slate-600">
                {b.bookingDate} · {b.bookingTime} ·{" "}
                {b.partySize === 1
                  ? t("trips.oneGuest")
                  : fmt(t("trips.guests"), { n: String(b.partySize) })}{" "}
                · {b.customerName}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <BookingStatusBadge status={b.status} />
              {(b.status === "CONFIRMED" || b.status === "PAID") && (
                <Link
                  href={`/payment/${b.id}`}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700"
                >
                  {b.status === "PAID"
                    ? t("trips.viewPayment")
                    : t("trips.payDeposit")}
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
