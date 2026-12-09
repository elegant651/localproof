"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import { Transaction } from "@solana/web3.js";
import type { Booking, Payment } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/i18n/dict";
import { useT } from "@/components/lang-provider";
import {
  detectWallets,
  type DetectedWallet,
  type WalletProvider,
} from "@/lib/wallets";

export function PaymentFlow({ bookingId }: { bookingId: string }) {
  const t = useT();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [payment, setPayment] = useState<Payment | null>(null);
  const [network, setNetwork] = useState("devnet");
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [wallet, setWallet] = useState<string | null>(null);
  const [wallets, setWallets] = useState<DetectedWallet[]>([]);
  const [provider, setProvider] = useState<WalletProvider | null>(null);
  const [manualSig, setManualSig] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState(t("pay.loading"));

  useEffect(() => {
    // Wallet extensions inject after load; rescan briefly so late
    // injections (e.g. Solflare) are still picked up.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWallets(detectWallets(window as unknown as Record<string, unknown>));
    const timer = setInterval(() => {
      setWallets(detectWallets(window as unknown as Record<string, unknown>));
    }, 1000);
    const stop = setTimeout(() => clearInterval(timer), 5000);
    return () => {
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, []);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`/api/bookings/${bookingId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Booking not found");
        setBooking(data.booking);
        setBusinessName(data.business?.name ?? "");
        if (
          data.booking.status === "CONFIRMED" ||
          data.booking.status === "PAID"
        ) {
          setStatus(t("pay.preparing"));
          const pr = await fetch("/api/payments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ bookingId }),
          });
          const pd = await pr.json();
          if (!pr.ok) throw new Error(pd.error ?? "Payment failed");
          setPayment(pd.payment);
          setNetwork(pd.network);
          setPayUrl(pd.solanaPayUrl ?? null);
          setBusinessName(pd.businessName ?? "");
          setStatus("");
        } else {
          setStatus("");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Load failed");
        setStatus("");
      }
    };
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  const connect = async (w: DetectedWallet) => {
    setError(null);
    try {
      const { publicKey } = await w.provider.connect();
      setProvider(w.provider);
      setWallet(publicKey.toBase58());
    } catch {
      setError(t("pay.rejected"));
    }
  };

  const payWithWallet = async () => {
    if (!payment) return;
    setError(null);
    setBusy(true);
    setStatus(t("pay.building"));
    try {
      const active = provider ?? wallets[0]?.provider ?? null;
      if (!active) throw new Error(t("pay.noWallet"));
      const address =
        wallet ?? (await active.connect()).publicKey.toBase58();
      setProvider(active);
      setWallet(address);
      const txRes = await fetch(`/api/payments/${payment.id}/transaction`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payer: address }),
      });
      const txData = await txRes.json();
      if (!txRes.ok) throw new Error(txData.error ?? "Build failed");
      setStatus(t("pay.waitingSig"));
      const tx = Transaction.from(
        Buffer.from(txData.transactionBase64, "base64"),
      );
      const { signature } = await active.signAndSendTransaction(tx);
      await submitSignature(payment.id, signature);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed");
      setStatus("");
    } finally {
      setBusy(false);
    }
  };

  const submitSignature = async (paymentId: string, signature: string) => {
    setBusy(true);
    setStatus(t("pay.verifying"));
    try {
      const res = await fetch(`/api/payments/${paymentId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signature }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        throw new Error(data.error ?? "Verification failed");
      }
      setPayment(data.payment);
      const br = await fetch(`/api/bookings/${bookingId}`);
      const bd = await br.json();
      if (br.ok) setBooking(bd.booking);
      setStatus("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
      setStatus("");
    } finally {
      setBusy(false);
    }
  };

  if (error && !booking) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm font-medium text-red-700">
        {error}
      </p>
    );
  }
  if (!booking) {
    return <p className="animate-pulse text-sm text-slate-500">{status}</p>;
  }

  if (booking.status === "PENDING") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
        <p className="font-bold text-amber-900">{t("pay.waitTitle")}</p>
        <p className="mt-2 text-sm text-amber-800">
          {fmt(t("pay.waitBody"), { name: businessName || "…" })}
        </p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => window.location.reload()}
        >
          {t("pay.refresh")}
        </Button>
      </div>
    );
  }

  if (!["CONFIRMED", "PAID"].includes(booking.status)) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
        <p className="font-bold">
          {fmt(t("pay.closed"), { status: booking.status.toLowerCase() })}
        </p>
        <p className="mt-2 text-sm text-slate-600">{t("pay.closedBody")}</p>
        <Link
          href="/my-trips"
          className="mt-4 inline-block text-sm font-semibold text-teal-700 hover:underline"
        >
          {t("pay.backTrips")}
        </Link>
      </div>
    );
  }

  if (payment?.status === "CONFIRMED" || booking.status === "PAID") {
    const sig = payment?.transactionSignature;
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <p className="text-lg font-bold text-emerald-900">
          {t("pay.successTitle")}
        </p>
        <p className="mt-2 text-sm text-emerald-800">
          {fmt(t("pay.successBody"), {
            n: String(payment?.amount ?? ""),
            c: payment?.currency ?? "",
            name: businessName,
            net: network,
          })}
        </p>
        {sig && (
          <p className="mt-3 break-all font-mono text-xs text-emerald-800">
            {sig}
          </p>
        )}
        {sig && (
          <a
            href={`https://explorer.solana.com/tx/${sig}?cluster=${network}`}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-sm font-semibold text-teal-700 hover:underline"
          >
            {t("pay.viewExplorer")}
          </a>
        )}
        <div className="mt-4">
          <Link
            href="/my-trips"
            className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-700"
          >
            {t("pay.backToTrips")}
          </Link>
        </div>
      </div>
    );
  }

  if (!payment) {
    return (
      <p className="animate-pulse text-sm text-slate-500">
        {status || t("pay.preparing")}
      </p>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
          {t("pay.deposit")}
        </p>
        <p className="mt-1 text-3xl font-bold">
          {payment.amount} {payment.currency}
        </p>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{t("pay.business")}</dt>
            <dd className="font-semibold">{businessName}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{t("pay.booking")}</dt>
            <dd className="font-medium">
              {booking.bookingDate} · {booking.bookingTime} ·{" "}
              {booking.partySize} guest{booking.partySize === 1 ? "" : "s"}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{t("pay.network")}</dt>
            <dd className="font-semibold">Solana {network}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{t("pay.merchantWallet")}</dt>
            <dd className="max-w-[220px] truncate font-mono text-xs">
              {payment.merchantWallet}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">{t("pay.status")}</dt>
            <dd className="font-semibold">{payment.status}</dd>
          </div>
        </dl>
        {error && (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
            {error}
          </p>
        )}
        {status && !error && (
          <p className="mt-4 animate-pulse text-sm text-slate-500">{status}</p>
        )}
        <div className="mt-4 space-y-2">
          {!wallet ? (
            wallets.length === 0 ? (
              <Button
                onClick={() => {
                  const found = detectWallets(
                    window as unknown as Record<string, unknown>,
                  );
                  setWallets(found);
                  if (found.length === 0) setError(t("pay.noWallet"));
                  else setError(null);
                }}
                className="w-full"
                disabled={busy}
              >
                {t("pay.connect")}
              </Button>
            ) : (
              wallets.map((w) => (
                <Button
                  key={w.name}
                  onClick={() => void connect(w)}
                  className="w-full"
                  disabled={busy}
                >
                  {fmt(t("pay.connectWith"), { name: w.name })}
                </Button>
              ))
            )
          ) : (
            <Button onClick={payWithWallet} className="w-full" disabled={busy}>
              {busy
                ? t("pay.processing")
                : fmt(t("pay.payNow"), { n: String(payment.amount) })}
            </Button>
          )}
          {wallet && (
            <p className="truncate text-center font-mono text-xs text-slate-500">
              {wallet}
            </p>
          )}
        </div>
        <p className="mt-4 text-xs text-slate-500">
          {t("pay.faucetNote").split("Circle faucet")[0]}
          <a
            href="https://faucet.circle.com"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-teal-700 hover:underline"
          >
            {t("pay.faucetLink")}
          </a>
          {t("pay.faucetNote").split("Circle faucet")[1] ?? ""}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
          {t("pay.mobileTitle")}
        </p>
        <div className="mx-auto mt-4 max-w-[220px] bg-white p-2">
          {payUrl && <QRCode value={payUrl} size={220} />}
        </div>
        <p className="mt-3 text-center text-xs text-slate-500">
          {t("pay.scanNote")}
        </p>
        <form
          className="mt-4 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (manualSig.trim())
              void submitSignature(payment.id, manualSig.trim());
          }}
        >
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {t("pay.pasteLabel")}
            </span>
            <input
              value={manualSig}
              onChange={(e) => setManualSig(e.target.value)}
              placeholder="5xK…"
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs focus:border-teal-600 focus:outline-none"
            />
          </label>
          <Button
            type="submit"
            variant="outline"
            className="w-full"
            disabled={busy || !manualSig.trim()}
          >
            {t("pay.verifyBtn")}
          </Button>
        </form>
      </div>
    </div>
  );
}
