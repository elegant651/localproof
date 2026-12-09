import { NextResponse } from "next/server";
import { z } from "zod";
import { getBusiness } from "@/lib/businesses";
import {
  createPayment,
  getBooking,
  listPayments,
  StoreError,
} from "@/lib/store";
import {
  DEPOSIT_USDC,
  getNetwork,
  getUsdcMintKey,
  merchantWalletFor,
  paymentReferenceFor,
  solanaPayUrl,
} from "@/lib/solana";

const createSchema = z.object({ bookingId: z.string().min(1) });

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ids = searchParams.get("booking_ids");
  try {
    const payments = await listPayments({
      bookingIds: ids ? ids.split(",").filter(Boolean) : undefined,
    });
    return NextResponse.json({ payments });
  } catch (err) {
    console.error("list payments failed:", err);
    return NextResponse.json(
      { error: "Could not list payments" },
      { status: 500 },
    );
  }
}

/**
 * Create (or resume) the deposit payment for a CONFIRMED booking.
 * Amount and merchant wallet are decided server-side.
 */
export async function POST(request: Request) {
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
    const booking = await getBooking(parsed.data.bookingId);
    if (!booking) {
      return NextResponse.json(
        { error: "Booking not found" },
        { status: 404 },
      );
    }
    if (booking.status !== "CONFIRMED" && booking.status !== "PAID") {
      return NextResponse.json(
        {
          error: `Payment is available after merchant confirmation (current status: ${booking.status})`,
        },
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
    return NextResponse.json(
      {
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
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("create payment failed:", err);
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Could not create payment" },
      { status: 500 },
    );
  }
}
