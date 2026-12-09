import { NextResponse } from "next/server";
import { listBookings } from "@/lib/store";
import type { BookingStatus } from "@/lib/types";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const bookings = await listBookings({
    businessId: searchParams.get("business_id") ?? undefined,
    status: (searchParams.get("status") as BookingStatus | null) ?? undefined,
  });
  return NextResponse.json({ bookings });
}
