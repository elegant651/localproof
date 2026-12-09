import { NextResponse } from "next/server";
import { getBusiness } from "@/lib/businesses";
import { getBooking, getPayment } from "@/lib/store";
import { getNetwork } from "@/lib/solana";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const payment = await getPayment(id);
  if (!payment) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }
  const booking = await getBooking(payment.bookingId);
  const business = booking ? await getBusiness(booking.businessId) : null;
  return NextResponse.json({
    payment,
    booking,
    businessName: business?.name ?? payment.bookingId,
    network: getNetwork(),
  });
}
