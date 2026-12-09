"use client";

import { useState } from "react";
import Link from "next/link";
import type { Business } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/i18n/dict";
import { useT } from "@/components/lang-provider";

const TIMES = [
  "11:00",
  "11:30",
  "12:00",
  "12:30",
  "13:00",
  "17:00",
  "17:30",
  "18:00",
  "18:30",
  "19:00",
  "19:30",
  "20:00",
  "20:30",
];

export function saveMyBooking(id: string) {
  try {
    const raw = localStorage.getItem("localproof:bookings");
    const ids: string[] = raw ? JSON.parse(raw) : [];
    if (!ids.includes(id)) {
      ids.push(id);
      localStorage.setItem("localproof:bookings", JSON.stringify(ids));
    }
  } catch {
    // localStorage unavailable — booking still exists server-side
  }
}

export function BookingForm({ business }: { business: Business }) {
  const t = useT();
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("18:00");
  const [partySize, setPartySize] = useState(2);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [requests, setRequests] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);

  if (bookingId) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <p className="text-lg font-bold text-emerald-900">
          {t("form.successTitle")}
        </p>
        <p className="mt-2 text-sm text-emerald-800">
          {fmt(t("form.successBody"), { name: business.name })}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Link
            href="/my-trips"
            className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-700"
          >
            {t("form.viewTrips")}
          </Link>
          <Link
            href={`/business/${business.id}`}
            className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold hover:bg-slate-50"
          >
            {t("form.backToBiz")}
          </Link>
        </div>
      </div>
    );
  }

  const inputCls =
    "h-11 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-teal-600 focus:outline-none";

  return (
    <form
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        setSubmitting(true);
        try {
          const res = await fetch("/api/bookings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              businessId: business.id,
              bookingDate: date,
              bookingTime: time,
              partySize,
              customerName: name.trim(),
              customerEmail: email.trim(),
              specialRequests: requests.trim(),
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error ?? "Booking failed");
          saveMyBooking(data.booking.id);
          setBookingId(data.booking.id);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Booking failed");
        } finally {
          setSubmitting(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {t("form.date")}
          </span>
          <input
            type="date"
            required
            min={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`${inputCls} mt-1`}
          />
        </label>
        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {t("form.time")}
          </span>
          <select
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={`${inputCls} mt-1`}
          >
            {TIMES.map((tm) => (
              <option key={tm} value={tm}>
                {tm}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {t("form.guests")}
          </span>
          <input
            type="number"
            required
            min={1}
            max={20}
            value={partySize}
            onChange={(e) => setPartySize(Number(e.target.value))}
            className={`${inputCls} mt-1`}
          />
        </label>
      </div>
      <label className="block">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
          {t("form.name")}
        </span>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("form.namePh")}
          maxLength={100}
          className={`${inputCls} mt-1`}
        />
      </label>
      <label className="block">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
          {t("form.email")}
        </span>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="jane@example.com"
          className={`${inputCls} mt-1`}
        />
      </label>
      <label className="block">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
          {t("form.requests")}
        </span>
        <textarea
          value={requests}
          onChange={(e) => setRequests(e.target.value)}
          placeholder={t("form.requestsPh")}
          maxLength={500}
          rows={3}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
        />
      </label>
      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      <Button type="submit" disabled={submitting} className="w-full">
        {submitting ? t("form.submitting") : t("form.submit")}
      </Button>
      <p className="text-xs text-slate-500">{t("form.note")}</p>
    </form>
  );
}
