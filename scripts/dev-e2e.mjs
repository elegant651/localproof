// End-to-end on-chain payment test against a local server.
// Booking -> confirm -> payment -> sign with throwaway payer -> verify -> PAID.
// Usage: BASE=http://localhost:3102 node scripts/dev-e2e.mjs
import { readFileSync } from "fs";
import { Connection, Keypair, Transaction } from "@solana/web3.js";

const BASE = process.env.BASE ?? "http://localhost:3102";
const payer = Keypair.fromSecretKey(
  Uint8Array.from(JSON.parse(readFileSync("/tmp/localproof-payer.json", "utf-8"))),
);
const connection = new Connection("https://api.devnet.solana.com", "confirmed");

const api = async (method, path, body) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${JSON.stringify(data)}`);
  return data;
};

const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

// 1. Book
const { booking } = await api("POST", "/api/bookings", {
  businessId: "b0000001-0000-4000-8000-000000000001",
  customerName: "E2E Tester",
  bookingDate: date,
  bookingTime: "18:00",
  partySize: 2,
});
console.log("1. booking", booking.id, booking.status);

// 2. Merchant confirms
const { booking: confirmed } = await api("PATCH", `/api/bookings/${booking.id}/status`, {
  status: "CONFIRMED",
});
console.log("2. confirmed", confirmed.status);

// 3. Payment request
const { payment } = await api("POST", "/api/payments", { bookingId: booking.id });
console.log("3. payment", payment.id, payment.amount, payment.currency, payment.status);

// 4. Server builds unsigned tx; payer signs and submits
const txData = await api("POST", `/api/payments/${payment.id}/transaction`, {
  payer: payer.publicKey.toBase58(),
});
const tx = Transaction.from(Buffer.from(txData.transactionBase64, "base64"));
tx.sign(payer);
const signature = await connection.sendRawTransaction(tx.serialize(), {
  skipPreflight: false,
  preflightCommitment: "confirmed",
});
console.log("4. submitted", signature);
await connection.confirmTransaction(signature, "confirmed");
console.log("   confirmed on devnet");

// 5. Backend verifies on-chain
const { payment: verified, verified: ok } = await api(
  "POST",
  `/api/payments/${payment.id}/verify`,
  { signature },
);
console.log("5. verify", ok, verified.status, "customer:", verified.customerWallet);

// 6. Booking must be PAID
const { booking: final } = await api("GET", `/api/bookings/${booking.id}`);
console.log("6. booking", final.status);
console.log(`EXPLORER https://explorer.solana.com/tx/${signature}?cluster=devnet`);
if (!ok || final.status !== "PAID") process.exit(1);
console.log("E2E_OK");
