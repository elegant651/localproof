import { NextResponse } from "next/server";
import { getBusiness } from "@/lib/businesses";
import { createBooking, StoreError } from "@/lib/store";
import { createBookingSchema } from "@/lib/types";
import {
  getIdempotent,
  idempotencyKeyFor,
  setIdempotent,
} from "@/lib/idempotency";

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
  // Accept both snake_case (agent API) and camelCase (web API).
  const raw = body as Record<string, unknown>;
  const normalized = {
    businessId: raw.businessId ?? raw.business_id,
    customerName:
      raw.customerName ?? raw.customer_name ?? raw.customer_information,
    customerEmail: raw.customerEmail ?? raw.customer_email ?? "",
    bookingDate: raw.bookingDate ?? raw.date ?? raw.booking_date,
    bookingTime: raw.bookingTime ?? raw.time ?? raw.booking_time,
    partySize: raw.partySize ?? raw.party_size,
    specialRequests: raw.specialRequests ?? raw.special_requests ?? "",
  };
  const parsed = createBookingSchema.safeParse(normalized);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid booking", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  try {
    const business = await getBusiness(parsed.data.businessId);
    if (!business) {
      return NextResponse.json({ error: "Business not found" }, { status: 404 });
    }
    if (!business.attributes.reservationAvailable) {
      return NextResponse.json(
        { error: "This business is walk-in only" },
        { status: 409 },
      );
    }
    const today = new Date().toISOString().slice(0, 10);
    if (parsed.data.bookingDate < today) {
      return NextResponse.json(
        { error: "Booking date must be today or later" },
        { status: 400 },
      );
    }
    const booking = await createBooking(parsed.data);
    const payload = { booking };
    if (idemKey) setIdempotent(idemKey, 201, payload);
    return NextResponse.json(payload, { status: 201 });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("v1 create booking failed:", err);
    return NextResponse.json(
      { error: "Could not create booking" },
      { status: 500 },
    );
  }
}
