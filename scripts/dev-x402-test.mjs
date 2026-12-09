// Live x402 test: 402 challenge -> sign exact payment -> paid data.
// Usage: BASE=http://localhost:3105 node scripts/dev-x402-test.mjs
import { readFileSync } from "fs";
import { x402Client } from "@x402/core/client";
import { x402HTTPClient } from "@x402/core/http";
import { registerExactSvmScheme } from "@x402/svm/exact/client";
import { createKeyPairSignerFromBytes } from "@solana/kit";

const BASE = process.env.BASE ?? "http://localhost:3105";
const BIZ = "b0000001-0000-4000-8000-000000000001";
const PATH =
  process.env.X402_PATH ?? `/api/v1/businesses/${BIZ}/verified-data`;
const METHOD = process.env.X402_METHOD ?? "GET";
const URL = `${BASE}${PATH}`;
const BODY = process.env.X402_BODY
  ? { method: METHOD, body: process.env.X402_BODY }
  : { method: METHOD };

const secret = Uint8Array.from(JSON.parse(readFileSync("/tmp/localproof-payer.json", "utf-8")));
const signer = await createKeyPairSignerFromBytes(secret);
const core = new x402Client();
registerExactSvmScheme(core, { signer });
const client = new x402HTTPClient(core);

// 1. Unpaid request must yield 402 with payment requirements.
const first = await fetch(URL, {
  ...BODY,
  headers: { "Content-Type": "application/json" },
});
console.log("unpaid ->", first.status);
if (first.status !== 402) throw new Error(`expected 402, got ${first.status}`);
const paymentRequired = client.getPaymentRequiredResponse(
  (name) => first.headers.get(name),
  await first.json(),
);
console.log("amount (atomic):", paymentRequired.accepts?.[0]?.amount, "| network:", paymentRequired.accepts?.[0]?.network);

// 2. Sign and retry.
const payload = await client.createPaymentPayload(paymentRequired);
const paid = await fetch(URL, {
  ...BODY,
  headers: {
    "Content-Type": "application/json",
    ...client.encodePaymentSignatureHeader(payload),
    "x-agent-identifier": "dev-x402-test",
  },
});
console.log("paid ->", paid.status);
if (paid.status !== 200) {
  console.log(await paid.text().then((t) => t.slice(0, 500)));
  throw new Error("paid request failed");
}
const data = await paid.json();
console.log("data keys:", Object.keys(data.data).join(","));
console.log("detail:", JSON.stringify(data.data).slice(0, 200));

// 3. Settlement proof from response headers.
const settlement = client.getPaymentSettleResponse((name) => paid.headers.get(name));
console.log("settlement tx:", settlement?.transaction ?? "(none)");
console.log(`EXPLORER https://explorer.solana.com/tx/${settlement?.transaction}?cluster=devnet`);
console.log("X402_OK");
