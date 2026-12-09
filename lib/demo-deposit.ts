import "server-only";
import { existsSync, readFileSync } from "fs";
import { Connection, Keypair, Transaction } from "@solana/web3.js";
import { getServerEnv } from "@/lib/env";
import { getBooking, listPayments } from "@/lib/store";
import {
  buildPaymentTransaction,
  DEPOSIT_USDC,
  getConnection,
} from "@/lib/solana";

/**
 * Demo-only custodial deposit payment for the `pay_booking_deposit` MCP
 * tool. The server pays the 1 USDC deposit from a throwaway demo wallet
 * and runs it through the real create → sign → verify flow, so a live
 * Claude Desktop session can close the loop to PAID. Gated by
 * DEMO_CUSTODIAL_PAY=true, fixed to the exact deposit amount.
 * Never enable in production.
 */
export interface DemoDepositResult {
  ok: boolean;
  status: string;
  body: unknown;
}

export async function demoPayDeposit(
  origin: string,
  bookingId: string,
): Promise<DemoDepositResult> {
  const env = getServerEnv();
  if (env.DEMO_CUSTODIAL_PAY !== "true") {
    return {
      ok: false,
      status: "demo_disabled",
      body: { error: "Demo payments are disabled on this server." },
    };
  }
  const keyPath = env.DEMO_PAYER_KEY_PATH || "/tmp/localproof-payer.json";
  try {
    if (!existsSync(keyPath)) {
      return {
        ok: false,
        status: "demo_wallet_missing",
        body: { error: "Demo wallet is not set up on this server." },
      };
    }
    const booking = await getBooking(bookingId);
    if (!booking) {
      return { ok: false, status: "not_found", body: { error: "Booking not found" } };
    }
    if (booking.status === "PAID") {
      const existing = (await listPayments({ bookingIds: [bookingId] })).find(
        (p) => p.transactionSignature,
      );
      const sig = existing?.transactionSignature ?? null;
      return {
        ok: true,
        status: "already_paid",
        body: {
          booking,
          payment: existing ?? null,
          explorer_url: sig
            ? `https://explorer.solana.com/tx/${sig}?cluster=devnet`
            : null,
        },
      };
    }
    if (booking.status !== "CONFIRMED") {
      return {
        ok: false,
        status: "not_confirmed",
        body: {
          error: `The merchant must confirm this booking first (status: ${booking.status}).`,
        },
      };
    }
    // Create (or resume) the deposit exactly like the web client does.
    const created = await fetch(`${origin}/api/v1/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ booking_id: bookingId }),
    });
    if (!created.ok) {
      const t = await created.text().catch(() => "");
      return {
        ok: false,
        status: "payment_create_failed",
        body: { error: `Could not create deposit (${created.status}): ${t.slice(0, 200)}` },
      };
    }
    const { payment } = (await created.json()) as {
      payment: { id: string; amount: number; merchantWallet: string; tokenMint: string };
    };
    if (Number(payment.amount) !== DEPOSIT_USDC) {
      return {
        ok: false,
        status: "amount_refused",
        body: { error: `Demo mode refuses deposit amount ${payment.amount}.` },
      };
    }
    // Server builds the tx (same builder the wallet flow uses); demo wallet signs.
    const payer = Keypair.fromSecretKey(
      Uint8Array.from(JSON.parse(readFileSync(keyPath, "utf-8")) as number[]),
    );
    const { transactionBase64 } = await buildPaymentTransaction({
      payer: payer.publicKey.toBase58(),
      merchantWallet: payment.merchantWallet,
      amount: Number(payment.amount),
      mint: payment.tokenMint,
    });
    const tx = Transaction.from(Buffer.from(transactionBase64, "base64"));
    tx.sign(payer);
    const connection: Connection = getConnection();
    const signature = await connection.sendRawTransaction(tx.serialize(), {
      skipPreflight: false,
      preflightCommitment: "confirmed",
    });
    await connection.confirmTransaction(signature, "confirmed");
    // Verify through the real endpoint so all rules + the PAID transition apply.
    const verifiedRes = await fetch(`${origin}/api/v1/payments/${payment.id}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ signature }),
    });
    const verifiedBody = (await verifiedRes.json().catch(() => ({}))) as {
      verified?: boolean;
      payment?: unknown;
      error?: string;
    };
    if (!verifiedRes.ok || !verifiedBody.verified) {
      return {
        ok: false,
        status: "verify_failed",
        body: {
          error: verifiedBody.error ?? `Verify failed (${verifiedRes.status})`,
          transaction: signature,
          explorer_url: `https://explorer.solana.com/tx/${signature}?cluster=devnet`,
        },
      };
    }
    const finalBooking = await getBooking(bookingId);
    return {
      ok: true,
      status: "ok",
      body: {
        booking: finalBooking ?? booking,
        payment: verifiedBody.payment,
        transaction: signature,
        explorer_url: `https://explorer.solana.com/tx/${signature}?cluster=devnet`,
        manage_url: `${origin}/my-trips`,
      },
    };
  } catch (err) {
    return {
      ok: false,
      status: "payment_failed",
      body: {
        error: `Demo deposit failed: ${err instanceof Error ? err.message : String(err)}`.slice(
          0,
          300,
        ),
      },
    };
  }
}
