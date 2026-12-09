import { NextResponse } from "next/server";
import { z } from "zod";
import {
  findPaymentBySignature,
  getPayment,
  updateBookingStatus,
  updatePayment,
} from "@/lib/store";
import { verifyPaymentTransaction } from "@/lib/solana";

const verifySchema = z.object({ signature: z.string().min(32).max(128) });

/**
 * Verify a submitted transaction on-chain. Only after real confirmation of
 * the USDC transfer does the payment become CONFIRMED and booking PAID.
 */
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
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  const { signature } = parsed.data;
  const payment = await getPayment(id);
  if (!payment) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }

  // Idempotent retry of the same signature.
  if (
    payment.transactionSignature === signature &&
    payment.status === "CONFIRMED"
  ) {
    return NextResponse.json({ payment, verified: true });
  }
  // Duplicate protection: one tx funds exactly one payment.
  const other = await findPaymentBySignature(signature);
  if (other && other.id !== payment.id) {
    return NextResponse.json(
      { error: "This transaction was already used for another payment" },
      { status: 409 },
    );
  }
  if (!["CREATED", "PENDING"].includes(payment.status)) {
    return NextResponse.json(
      { error: `Payment is already ${payment.status}` },
      { status: 409 },
    );
  }
  if (payment.expiresAt && new Date(payment.expiresAt) < new Date()) {
    const expired = await updatePayment(id, { status: "EXPIRED" });
    return NextResponse.json(
      { error: "Payment request expired", payment: expired },
      { status: 410 },
    );
  }

  const result = await verifyPaymentTransaction({
    signature,
    merchantWallet: payment.merchantWallet,
    amount: payment.amount,
    mint: payment.tokenMint,
  });
  if (!result.ok) {
    await updatePayment(id, {
      status: "PENDING",
      transactionSignature: signature,
    });
    return NextResponse.json(
      { error: result.reason ?? "Verification failed", verified: false },
      { status: 422 },
    );
  }

  const confirmed = await updatePayment(id, {
    status: "CONFIRMED",
    transactionSignature: signature,
    customerWallet: result.customerWallet ?? payment.customerWallet,
    confirmedAt: new Date().toISOString(),
  });
  try {
    await updateBookingStatus(payment.bookingId, "PAID");
  } catch (err) {
    console.error("booking PAID transition failed:", err);
    // Payment is confirmed on-chain; booking update is retried by merchant.
  }
  return NextResponse.json({ payment: confirmed, verified: true });
}
