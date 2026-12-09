import "server-only";
import { createHash } from "crypto";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountInstruction,
  createTransferInstruction,
  getAssociatedTokenAddress,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { getServerEnv, getUsdcMint } from "@/lib/env";

/** Fixed reservation deposit for the MVP demo. */
export const DEPOSIT_USDC = 1;
export const USDC_DECIMALS = 6;

export function getConnection(): Connection {
  const env = getServerEnv();
  const url = env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
  return new Connection(url, "confirmed");
}

export function getNetwork(): "devnet" | "mainnet-beta" {
  return getServerEnv().SOLANA_NETWORK;
}

export function getUsdcMintKey(): PublicKey {
  const mint =
    getUsdcMint() ?? "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
  return new PublicKey(mint);
}

/**
 * Demo merchant wallet: deterministic per business so the hackathon build
 * works without merchant onboarding. Production must store each merchant's
 * real wallet in the database instead.
 */
export function merchantWalletFor(businessId: string): PublicKey {
  const seed = createHash("sha256")
    .update(`localproof-merchant:${businessId}`)
    .digest();
  return Keypair.fromSeed(seed).publicKey;
}

/** Deterministic Solana Pay reference key so mobile-wallet payments are findable. */
export function paymentReferenceFor(paymentId: string): PublicKey {
  const seed = createHash("sha256")
    .update(`localproof-ref:${paymentId}`)
    .digest();
  return Keypair.fromSeed(seed).publicKey;
}

export function solanaPayUrl(opts: {
  recipient: string;
  amount: number;
  mint: string;
  reference: string;
  label: string;
  message: string;
}): string {
  const params = new URLSearchParams({
    amount: opts.amount.toFixed(USDC_DECIMALS),
    "spl-token": opts.mint,
    reference: opts.reference,
    label: opts.label,
    message: opts.message,
  });
  return `solana:${opts.recipient}?${params.toString()}`;
}

/**
 * Build an unsigned USDC transfer transaction. The server decides the amount
 * and recipient; the traveler only signs. Returns base64 transaction.
 */
export async function buildPaymentTransaction(opts: {
  payer: string;
  merchantWallet: string;
  amount: number;
  mint?: string;
}): Promise<{ transactionBase64: string; merchantAta: string }> {
  const connection = getConnection();
  const payerKey = new PublicKey(opts.payer);
  const merchantKey = new PublicKey(opts.merchantWallet);
  const mintKey = opts.mint ? new PublicKey(opts.mint) : getUsdcMintKey();

  const payerAta = await getAssociatedTokenAddress(mintKey, payerKey);
  const merchantAta = await getAssociatedTokenAddress(mintKey, merchantKey);

  const tx = new Transaction();
  const merchantAtaInfo = await connection.getAccountInfo(merchantAta);
  if (!merchantAtaInfo) {
    // Payer funds the ATA creation so demo merchants need no setup.
    tx.add(
      createAssociatedTokenAccountInstruction(
        payerKey,
        merchantAta,
        merchantKey,
        mintKey,
      ),
    );
  }
  const rawAmount = Math.round(opts.amount * 10 ** USDC_DECIMALS);
  tx.add(
    createTransferInstruction(
      payerAta,
      merchantAta,
      payerKey,
      rawAmount,
      [],
      TOKEN_PROGRAM_ID,
    ),
  );
  tx.feePayer = payerKey;
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  const serialized = tx.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });
  return {
    transactionBase64: Buffer.from(serialized).toString("base64"),
    merchantAta: merchantAta.toBase58(),
  };
}

export interface VerifyResult {
  ok: boolean;
  reason?: string;
  customerWallet?: string;
  amountReceived?: number;
}

/**
 * Verify an on-chain USDC payment. Checks confirmation, no program error,
 * correct mint, correct merchant recipient, and sufficient amount by
 * comparing pre/post token balances. Never trusts the signature alone.
 */
export async function verifyPaymentTransaction(opts: {
  signature: string;
  merchantWallet: string;
  amount: number;
  mint?: string;
}): Promise<VerifyResult> {
  const connection = getConnection();
  const mintKey = (opts.mint ?? getUsdcMintKey().toBase58()).toString();
  let tx;
  try {
    tx = await connection.getTransaction(opts.signature, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
  } catch (err) {
    return {
      ok: false,
      reason: `RPC lookup failed: ${err instanceof Error ? err.message : "unknown"}`,
    };
  }
  if (!tx) {
    return { ok: false, reason: "Transaction not found on this network." };
  }
  if (tx.meta?.err) {
    return { ok: false, reason: "Transaction failed on-chain." };
  }
  const pre = tx.meta?.preTokenBalances ?? [];
  const post = tx.meta?.postTokenBalances ?? [];
  const preByIndex = new Map(pre.map((b) => [b.accountIndex, b]));
  let received = 0;
  let sender: string | null = null;
  for (const bal of post) {
    if (bal.mint !== mintKey) continue;
    const before = Number(
      preByIndex.get(bal.accountIndex)?.uiTokenAmount.uiAmount ?? 0,
    );
    const after = Number(bal.uiTokenAmount.uiAmount ?? 0);
    const delta = after - before;
    if (
      delta > 0 &&
      bal.owner === opts.merchantWallet &&
      delta + 1e-9 >= opts.amount
    ) {
      received = delta;
    }
    if (delta < 0 && sender === null) {
      sender = bal.owner ?? null;
    }
  }
  if (received <= 0) {
    return {
      ok: false,
      reason: `No USDC transfer of ${opts.amount} to the merchant wallet found in this transaction.`,
    };
  }
  return {
    ok: true,
    customerWallet: sender ?? undefined,
    amountReceived: received,
  };
}
