import { NextResponse } from "next/server";
import { z } from "zod";
import { PublicKey } from "@solana/web3.js";
import { getPayment, updatePayment } from "@/lib/store";
import { buildPaymentTransaction } from "@/lib/solana";

const txSchema = z.object({ payer: z.string().min(32).max(64) });

/** Build the unsigned USDC transfer for the connected wallet to sign. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = txSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payer" }, { status: 400 });
  }
  try {
    new PublicKey(parsed.data.payer);
  } catch {
    return NextResponse.json(
      { error: "Invalid payer address" },
      { status: 400 },
    );
  }
  const payment = await getPayment(id);
  if (!payment) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }
  if (!["CREATED", "PENDING"].includes(payment.status)) {
    return NextResponse.json(
      { error: `Payment is already ${payment.status}` },
      { status: 409 },
    );
  }
  if (payment.expiresAt && new Date(payment.expiresAt) < new Date()) {
    await updatePayment(id, { status: "EXPIRED" });
    return NextResponse.json(
      { error: "Payment request expired — ask for a new one" },
      { status: 410 },
    );
  }
  try {
    const tx = await buildPaymentTransaction({
      payer: parsed.data.payer,
      merchantWallet: payment.merchantWallet,
      amount: payment.amount,
      mint: payment.tokenMint,
    });
    await updatePayment(id, {
      status: "PENDING",
      customerWallet: parsed.data.payer,
    });
    return NextResponse.json({
      transactionBase64: tx.transactionBase64,
      merchantAta: tx.merchantAta,
      amount: payment.amount,
      currency: payment.currency,
      merchantWallet: payment.merchantWallet,
      tokenMint: payment.tokenMint,
    });
  } catch (err) {
    console.error("build payment tx failed:", err);
    return NextResponse.json(
      { error: "Could not build transaction (RPC unavailable?)" },
      { status: 502 },
    );
  }
}
