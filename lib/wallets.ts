import type { Transaction } from "@solana/web3.js";

/** Minimal surface we need from any injected Solana wallet. */
export interface WalletProvider {
  connect(): Promise<{ publicKey: { toBase58(): string } }>;
  signAndSendTransaction(tx: Transaction): Promise<{ signature: string }>;
}

export interface DetectedWallet {
  name: string;
  provider: WalletProvider;
}

type WindowLike = Record<string, unknown>;

function asProvider(v: unknown): WalletProvider | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (
    typeof o.connect === "function" &&
    typeof o.signAndSendTransaction === "function"
  ) {
    return o as unknown as WalletProvider;
  }
  return null;
}

function isPhantom(v: unknown): boolean {
  return (
    !!v &&
    typeof v === "object" &&
    (v as Record<string, unknown>).isPhantom === true
  );
}

/**
 * Detect injected Solana wallets. Phantom exposes window.solana
 * (and window.phantom.solana); Solflare exposes window.solflare.
 * Takes an injectable window object so the logic is unit-testable.
 */
export function detectWallets(w: WindowLike | undefined): DetectedWallet[] {
  if (!w) return [];
  const found: DetectedWallet[] = [];
  const seen = new Set<object>();
  const push = (name: string, v: unknown) => {
    const provider = asProvider(v);
    if (provider && !seen.has(provider)) {
      seen.add(provider);
      found.push({ name, provider });
    }
  };
  const phantom = w.phantom as Record<string, unknown> | undefined;
  push("Phantom", phantom?.solana);
  // window.solana is Phantom's main handle, but label honestly if occupied
  // by something else (e.g. another wallet's compatibility shim).
  push(isPhantom(w.solana) ? "Phantom" : "Solana wallet", w.solana);
  push("Solflare", w.solflare);
  return found;
}
