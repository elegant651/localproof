import { NextResponse } from "next/server";
import { getBusiness } from "@/lib/businesses";
import { getBooking } from "@/lib/store";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const booking = await getBooking(id);
  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }
  const business = await getBusiness(booking.businessId);
  return NextResponse.json({ booking, business });
}
