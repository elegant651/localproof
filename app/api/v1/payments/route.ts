import { NextResponse } from "next/server";
import { z } from "zod";
import { getBusiness } from "@/lib/businesses";
import { createPayment, getBooking, listPayments, StoreError } from "@/lib/store";
import {
  DEPOSIT_USDC,
  getNetwork,
  getUsdcMintKey,
  merchantWalletFor,
  paymentReferenceFor,
  solanaPayUrl,
} from "@/lib/solana";
import {
  getIdempotent,
  idempotencyKeyFor,
  setIdempotent,
} from "@/lib/idempotency";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ids = searchParams.get("booking_ids");
  const payments = await listPayments({
    bookingIds: ids ? ids.split(",").filter(Boolean) : undefined,
  });
  return NextResponse.json({ payments });
}

const createSchema = z.object({
  booking_id: z.string().min(1),
});

/**
 * Create (or resume) the merchant-commerce deposit for a CONFIRMED booking.
 * Separate from x402 API_ACCESS payments, which go to the LocalProof treasury.
 */
export async function POST(request: Request) {
  const idemKey = idempotencyKeyFor(request);
  if (idemKey) {
    const cached = getIdempotent(idemKey);
    if (cached) {
      return NextResponse.json(cached.body, { status: cached.status });
    }
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  try {
    const booking = await getBooking(parsed.data.booking_id);
    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }
    if (booking.status !== "CONFIRMED" && booking.status !== "PAID") {
      return NextResponse.json(
        { error: `Payment requires a CONFIRMED booking (is ${booking.status})` },
        { status: 409 },
      );
    }
    const business = await getBusiness(booking.businessId);
    const merchantWallet = merchantWalletFor(booking.businessId).toBase58();
    const mint = getUsdcMintKey().toBase58();
    const payment = await createPayment({
      bookingId: booking.id,
      amount: DEPOSIT_USDC,
      tokenMint: mint,
      merchantWallet,
    });
    const payload = {
      payment,
      booking,
      businessName: business?.name ?? booking.businessId,
      network: getNetwork(),
      solanaPayUrl: solanaPayUrl({
        recipient: merchantWallet,
        amount: payment.amount,
        mint,
        reference: paymentReferenceFor(payment.id).toBase58(),
        label: "LocalProof",
        message: `Deposit for ${business?.name ?? "booking"} (${booking.id.slice(0, 8)})`,
      }),
    };
    if (idemKey) setIdempotent(idemKey, 201, payload);
    return NextResponse.json(payload, { status: 201 });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("v1 create payment failed:", err);
    return NextResponse.json({ error: "Could not create payment" }, { status: 500 });
  }
}
