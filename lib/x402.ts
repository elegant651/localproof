import "server-only";
import { createHash } from "crypto";
import {
  Keypair,
  PublicKey,
  Transaction,
  VersionedTransaction,
} from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { x402ResourceServer } from "@x402/next";
import { HTTPFacilitatorClient } from "@x402/core/server";
import type { RoutesConfig } from "@x402/core/server";
import { ExactSvmScheme } from "@x402/svm/exact/server";
import { getServerEnv } from "@/lib/env";

/** CAIP-2 id for Solana devnet. */
export const SOLANA_DEVNET_ID =
  "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";

export const FACILITATOR_URL =
  process.env.X402_FACILITATOR_URL ?? "https://x402.org/facilitator";

/**
 * LocalProof treasury for API_ACCESS payments. Override with LOCALPROOF_WALLET
 * in production; the deterministic fallback is devnet-demo only.
 */
export function treasuryWallet(): string {
  const env = getServerEnv();
  if (env.LOCALPROOF_WALLET) return env.LOCALPROOF_WALLET;
  return Keypair.fromSeed(
    createHash("sha256").update("localproof-treasury-v1").digest(),
  ).publicKey.toBase58();
}

export interface X402Product {
  code: string;
  price: string;
  description: string;
}

/** Mirrors the api_products table; server config is the source of truth. */
export const X402_PRODUCTS: Record<string, X402Product> = {
  "verified-data": {
    code: "verified-data",
    price: "$0.005",
    description: "Verified business data with provenance",
  },
  "multilingual-menu": {
    code: "multilingual-menu",
    price: "$0.01",
    description: "Full multilingual menu with provenance",
  },
};

let cached: x402ResourceServer | null = null;

export function getX402Server(): x402ResourceServer {
  if (!cached) {
    const facilitator = new HTTPFacilitatorClient({ url: FACILITATOR_URL });
    cached = new x402ResourceServer(facilitator).register(
      SOLANA_DEVNET_ID,
      new ExactSvmScheme({
        rpcUrl:
          process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com",
      }),
    );
  }
  return cached;
}

export function routeConfigFor(
  pathPattern: string,
  productCode: string,
): RoutesConfig {
  const product = X402_PRODUCTS[productCode];
  if (!product) throw new Error(`Unknown x402 product: ${productCode}`);
  return {
    [pathPattern]: {
      accepts: [
        {
          scheme: "exact",
          price: product.price,
          network: SOLANA_DEVNET_ID,
          payTo: treasuryWallet(),
        },
      ],
      description: product.description,
    },
  };
}

/**
 * Best-effort payer extraction from a v2 PAYMENT-SIGNATURE header. The exact
 * SVM payload carries a base64 transaction; the SPL TransferChecked authority
 * is the payer. Handles legacy and versioned transactions. Returns null when
 * the shape is unfamiliar — never throws.
 */
export function payerFromPaymentHeader(headerValue: string | null): string | null {
  if (!headerValue) return null;
  try {
    const outer = JSON.parse(
      Buffer.from(headerValue, "base64url").toString("utf-8"),
    ) as { payload?: { transaction?: string } };
    const raw = outer?.payload?.transaction;
    if (!raw) return null;
    const bytes = Buffer.from(raw, "base64");
    // Versioned first (covers v0; legacy throws and falls through).
    try {
      const vtx = VersionedTransaction.deserialize(bytes);
      const msg = vtx.message;
      const compiled = "compiledInstructions" in msg ? msg.compiledInstructions : [];
      const staticKeys =
        "staticAccountKeys" in msg ? (msg.staticAccountKeys as PublicKey[]) : [];
      for (const ix of compiled as {
        programIdIndex: number;
        accountKeyIndexes: number[];
        data: Uint8Array;
      }[]) {
        const programId = staticKeys[ix.programIdIndex];
        if (
          programId?.equals(TOKEN_PROGRAM_ID) &&
          ix.data.length >= 10 &&
          ix.data[0] === 12 &&
          ix.accountKeyIndexes.length >= 4
        ) {
          return staticKeys[ix.accountKeyIndexes[3]].toBase58();
        }
      }
    } catch {
      // Not a versioned transaction — try legacy below.
    }
    try {
      const tx = Transaction.from(bytes);
      for (const ix of tx.instructions) {
        if (
          ix.programId.equals(TOKEN_PROGRAM_ID) &&
          ix.data.length >= 10 &&
          ix.data[0] === 12 &&
          ix.keys.length >= 4
        ) {
          return ix.keys[3].pubkey.toBase58();
        }
      }
    } catch {
      // Unparseable — payer stays unknown.
    }
    return null;
  } catch {
    return null;
  }
}
