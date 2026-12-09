"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Booking, BookingStatus, Business, Payment } from "@/lib/types";
import { BookingStatusBadge } from "@/components/status-badge";
import { MerchantBusinessEditor } from "@/components/merchant-business-editor";
import { fmt } from "@/lib/i18n/dict";
import { useT } from "@/components/lang-provider";

const REFRESH_SECONDS = 15;

export default function MerchantDashboardPage() {
  const t = useT();
  const [demoMode, setDemoMode] = useState(false);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [businessId, setBusinessId] = useState("");
  const [status, setStatus] = useState("");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [payments, setPayments] = useState<Record<string, Payment>>({});
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [tab, setTab] = useState<"bookings" | "businesses">("bookings");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadBusinesses = useCallback(() => {
    fetch("/api/businesses")
      .then((r) => r.json())
      .then((d) => setBusinesses(d.businesses ?? []))
      .catch(() => setBusinesses([]));
  }, []);

  useEffect(() => {
    // Client-only gate: localStorage is unavailable during SSR.
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDemoMode(localStorage.getItem("localproof:merchant") === "demo");
    } catch {
      setDemoMode(false);
    }
    loadBusinesses();
  }, [loadBusinesses]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams();
      if (businessId) params.set("business_id", businessId);
      if (status) params.set("status", status);
      const res = await fetch(`/api/bookings?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load bookings");
      setBookings(data.bookings);
      if (data.bookings.length > 0) {
        const ids = data.bookings.map((b: Booking) => b.id).join(",");
        const pr = await fetch(
          `/api/payments?booking_ids=${encodeURIComponent(ids)}`,
        );
        const pd = await pr.json();
        if (pr.ok) {
          const map: Record<string, Payment> = {};
          for (const p of pd.payments as Payment[]) map[p.bookingId] = p;
          setPayments(map);
        }
      } else {
        setPayments({});
      }
      setUpdatedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    }
  }, [businessId, status]);

  useEffect(() => {
    // Initial data fetch on mount / filter change, plus polling so new
    // reservation requests appear without a manual refresh.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (demoMode) void load();
    if (!demoMode) return;
    timer.current = setInterval(() => void load(), REFRESH_SECONDS * 1000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [demoMode, load]);

  const setBookingStatus = async (id: string, next: BookingStatus) => {
    setActing(id);
    setError(null);
    try {
      const res = await fetch(`/api/bookings/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Update failed");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setActing(null);
    }
  };

  if (!demoMode) {
    return (
      <div className="mx-auto max-w-md px-6 py-14 text-center">
        <h1 className="text-2xl font-bold">{t("mdash.signinTitle")}</h1>
        <p className="mt-2 text-sm text-slate-600">{t("mdash.signinBody")}</p>
        <Link
          href="/merchant/login"
          className="mt-4 inline-block rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-700"
        >
          {t("mdash.signinCta")}
        </Link>
      </div>
    );
  }

  const reservable = businesses.filter(
    (b) => b.attributes.reservationAvailable,
  );
  const bizName = (id: string) =>
    businesses.find((b) => b.id === id)?.name ?? id.slice(0, 8);
  const paidTotal = bookings
    .filter((b) => b.status === "PAID" || b.status === "COMPLETED")
    .reduce((sum, b) => sum + (payments[b.id]?.amount ?? 0), 0);
  const pendingCount = bookings.filter((b) => b.status === "PENDING").length;

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">
            {t("mdash.title")}{" "}
            {pendingCount > 0 && (
              <span className="ml-1 rounded-full bg-amber-400 px-2 py-0.5 align-middle text-xs font-bold text-amber-950">
                {pendingCount} PENDING
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t("mdash.subtitle")}</p>
          <p className="mt-1 text-xs text-slate-400">
            {fmt(t("mdash.autoRefresh"), { n: String(REFRESH_SECONDS) })}
            {updatedAt ? ` · ${updatedAt}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold hover:bg-slate-50"
          >
            {t("mdash.refresh")}
          </button>
          <p className="rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-bold text-emerald-800">
            {fmt(t("mdash.collected"), { n: paidTotal.toFixed(2) })}
          </p>
        </div>
      </div>

      <div className="mt-6 flex gap-2">
        {(["bookings", "businesses"] as const).map((tb) => (
          <button
            key={tb}
            type="button"
            onClick={() => setTab(tb)}
            className={`rounded-lg px-4 py-2 text-sm font-bold ${
              tab === tb
                ? "bg-slate-900 text-white"
                : "border border-slate-300 bg-white hover:bg-slate-50"
            }`}
          >
            {tb === "bookings" ? t("meditor.tabBookings") : t("meditor.tabBusinesses")}
          </button>
        ))}
      </div>

      {tab === "bookings" ? (
        <>
      <div className="mt-6 flex flex-wrap gap-3">
        <select
          value={businessId}
          onChange={(e) => setBusinessId(e.target.value)}
          className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="">{t("mdash.allBiz")}</option>
          {reservable.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="">{t("mdash.allStatuses")}</option>
          {[
            "PENDING",
            "CONFIRMED",
            "PAID",
            "COMPLETED",
            "REJECTED",
            "CANCELLED",
            "EXPIRED",
          ].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}

      <div className="mt-4 space-y-3">
        {bookings.map((b) => {
          const p = payments[b.id];
          return (
            <div
              key={b.id}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold">{bizName(b.businessId)}</p>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {b.bookingDate} · {b.bookingTime} · {b.partySize} guest
                    {b.partySize === 1 ? "" : "s"} · {b.customerName}
                    {b.customerEmail ? ` (${b.customerEmail})` : ""}
                  </p>
                  {b.specialRequests && (
                    <p className="mt-1 text-sm text-slate-500">
                      “{b.specialRequests}”
                    </p>
                  )}
                  {p && (
                    <p className="mt-1 font-mono text-xs text-slate-500">
                      {t("mdash.payment")}: {p.amount} {p.currency} · {p.status}
                      {p.transactionSignature
                        ? ` · ${p.transactionSignature.slice(0, 12)}…`
                        : ""}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <BookingStatusBadge status={b.status} />
                  {b.status === "PENDING" && (
                    <>
                      <button
                        type="button"
                        disabled={acting === b.id}
                        onClick={() => void setBookingStatus(b.id, "CONFIRMED")}
                        className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
                      >
                        {t("mdash.confirm")}
                      </button>
                      <button
                        type="button"
                        disabled={acting === b.id}
                        onClick={() => void setBookingStatus(b.id, "REJECTED")}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold hover:bg-slate-50 disabled:opacity-50"
                      >
                        {t("mdash.reject")}
                      </button>
                    </>
                  )}
                  {b.status === "PAID" && (
                    <button
                      type="button"
                      disabled={acting === b.id}
                      onClick={() => void setBookingStatus(b.id, "COMPLETED")}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-50"
                    >
                      {t("mdash.complete")}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {bookings.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            {t("mdash.empty")}
          </div>
        )}
      </div>
        </>
      ) : (
        <MerchantBusinessEditor
          businesses={businesses}
          onChanged={() => {
            loadBusinesses();
            void load();
          }}
        />
      )}
    </div>
  );
}
