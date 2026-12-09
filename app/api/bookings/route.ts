import { NextResponse } from "next/server";
import { getBusiness } from "@/lib/businesses";
import { createBooking, listBookings, StoreError } from "@/lib/store";
import { createBookingSchema } from "@/lib/types";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ids = searchParams.get("ids");
  try {
    const bookings = await listBookings({
      businessId: searchParams.get("business_id") ?? undefined,
      status:
        (searchParams.get("status") as
          | "PENDING"
          | "CONFIRMED"
          | "REJECTED"
          | "CANCELLED"
          | "EXPIRED"
          | "PAID"
          | "COMPLETED"
          | null) ?? undefined,
      ids: ids ? ids.split(",").filter(Boolean) : undefined,
    });
    return NextResponse.json({ bookings });
  } catch (err) {
    console.error("list bookings failed:", err);
    return NextResponse.json(
      { error: "Could not list bookings" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid booking", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const input = parsed.data;
  try {
    const business = await getBusiness(input.businessId);
    if (!business) {
      return NextResponse.json(
        { error: "Business not found" },
        { status: 404 },
      );
    }
    if (!business.attributes.reservationAvailable) {
      return NextResponse.json(
        { error: "This business is walk-in only" },
        { status: 409 },
      );
    }
    const today = new Date().toISOString().slice(0, 10);
    if (input.bookingDate < today) {
      return NextResponse.json(
        { error: "Booking date must be today or later" },
        { status: 400 },
      );
    }
    const booking = await createBooking(input);
    return NextResponse.json({ booking }, { status: 201 });
  } catch (err) {
    console.error("create booking failed:", err);
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Could not create booking" },
      { status: 500 },
    );
  }
}
