import "server-only";
import { existsSync, readFileSync } from "fs";
import { x402Client } from "@x402/core/client";
import { x402HTTPClient } from "@x402/core/http";
import { registerExactSvmScheme } from "@x402/svm/exact/client";
import { createKeyPairSignerFromBytes } from "@solana/kit";
import { getServerEnv } from "@/lib/env";

/**
 * Demo-only custodial x402 purchase for the `buy_verified_data` MCP tool.
 * The server pays from a throwaway demo wallet so a live Claude Desktop
 * session can show the full paid flow. Gated by DEMO_CUSTODIAL_PAY=true,
 * hard-capped per call. Never enable in production.
 */
export interface DemoBuyResult {
  ok: boolean;
  status: string;
  body: unknown;
}

const PRICE_CAP_ATOMIC = BigInt(10000); // $0.01 USDC (6 decimals)

export async function demoBuyVerifiedData(
  origin: string,
  businessId: string,
): Promise<DemoBuyResult> {
  const env = getServerEnv();
  if (env.DEMO_CUSTODIAL_PAY !== "true") {
    return {
      ok: false,
      status: "demo_disabled",
      body: { error: "Demo purchasing is disabled on this server." },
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
    const secret = Uint8Array.from(
      JSON.parse(readFileSync(keyPath, "utf-8")) as number[],
    );
    const signer = await createKeyPairSignerFromBytes(secret);
    const core = new x402Client();
    registerExactSvmScheme(core, { signer });
    const x402 = new x402HTTPClient(core);
    const url = `${origin}/api/v1/businesses/${businessId}/verified-data`;

    const first = await fetch(url, {
      headers: { "Content-Type": "application/json" },
    });
    if (first.status === 404) {
      return {
        ok: false,
        status: "not_found",
        body: { error: "Business not found" },
      };
    }
    if (first.status !== 402) {
      return {
        ok: false,
        status: "unexpected",
        body: { error: `Expected a 402 challenge, got ${first.status}` },
      };
    }
    const reqs = x402.getPaymentRequiredResponse(
      (name: string) => first.headers.get(name) ?? undefined,
      await first.json(),
    );
    // v2 amounts are u64 strings in atomic units (USDC: 6 decimals).
    const rawAmount = String(reqs.accepts?.[0]?.amount ?? "");
    const atomic = /^\d+$/.test(rawAmount) ? BigInt(rawAmount) : BigInt(-1);
    if (atomic < BigInt(0) || atomic > PRICE_CAP_ATOMIC) {
      return {
        ok: false,
        status: "price_refused",
        body: { error: `Demo mode refuses amount ${rawAmount || "unknown"}.` },
      };
    }
    const price = Number(atomic) / 1000000;
    const payload = await x402.createPaymentPayload(reqs);
    const paid = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        ...x402.encodePaymentSignatureHeader(payload),
        "x-agent-identifier": "demo-buy-tool",
      },
    });
    if (paid.status !== 200) {
      return {
        ok: false,
        status: "payment_failed",
        body: { error: `Payment failed with status ${paid.status}` },
      };
    }
    const data = await paid.json();
    const settle = x402.getPaymentSettleResponse(
      (name: string) => paid.headers.get(name) ?? undefined,
    );
    const tx = settle?.transaction ?? null;
    return {
      ok: true,
      status: "ok",
      body: {
        data: data.data,
        business_url: `${origin}/business/${businessId}`,
        payment: {
          amount: price,
          currency: "USDC",
          transaction: tx,
          explorer_url: tx
            ? `https://explorer.solana.com/tx/${tx}?cluster=devnet`
            : null,
        },
      },
    };
  } catch (err) {
    return {
      ok: false,
      status: "payment_failed",
      body: {
        error: `Demo purchase failed: ${err instanceof Error ? err.message : String(err)}`.slice(
          0,
          300,
        ),
      },
    };
  }
}
