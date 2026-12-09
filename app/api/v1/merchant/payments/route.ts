import { NextResponse } from "next/server";
import { listPayments } from "@/lib/store";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ids = searchParams.get("booking_ids");
  const payments = await listPayments({
    bookingIds: ids ? ids.split(",").filter(Boolean) : undefined,
  });
  return NextResponse.json({ payments });
}
