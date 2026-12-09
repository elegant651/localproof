// One-time: migrate .data/store.json rows into live Supabase via REST.
// Usage: node scripts/dev-migrate-store.mjs
import { existsSync, readFileSync } from "fs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf-8")
    .split("\n")
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1)];
    }),
);
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("Missing Supabase keys in .env.local");
}
if (!existsSync(".data/store.json")) {
  console.log("No local store to migrate.");
  process.exit(0);
}
const store = JSON.parse(readFileSync(".data/store.json", "utf-8"));

const post = async (table, row) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates",
    },
    body: JSON.stringify(row),
  });
  if (!res.ok) throw new Error(`${table}: ${res.status} ${await res.text()}`);
};

for (const b of store.bookings ?? []) {
  await post("bookings", {
    id: b.id,
    business_id: b.businessId,
    customer_name: b.customerName,
    customer_email: b.customerEmail,
    booking_date: b.bookingDate,
    booking_time: b.bookingTime,
    party_size: b.partySize,
    special_requests: b.specialRequests,
    status: b.status,
  });
  console.log("booking", b.id, b.status);
}
for (const p of store.payments ?? []) {
  await post("payments", {
    id: p.id,
    booking_id: p.bookingId,
    amount: p.amount,
    currency: p.currency,
    token_mint: p.tokenMint,
    merchant_wallet: p.merchantWallet,
    customer_wallet: p.customerWallet,
    transaction_signature: p.transactionSignature,
    status: p.status,
    confirmed_at: p.confirmedAt,
    expires_at: p.expiresAt,
  });
  console.log("payment", p.id, p.status);
}
for (const e of store.events ?? []) {
  await post("recommendation_events", {
    session_id: e.sessionId,
    business_id: e.businessId,
    recommendation_rank: e.recommendationRank,
    query_category: e.queryCategory,
    language: e.language,
    booking_id: e.bookingId,
  });
}
console.log(`events: ${(store.events ?? []).length}`);
console.log("MIGRATE_OK");
