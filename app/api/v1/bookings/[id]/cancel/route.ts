import { NextResponse } from "next/server";
import { StoreError, updateBookingStatus } from "@/lib/store";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const booking = await updateBookingStatus(id, "CANCELLED");
    return NextResponse.json({ booking });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not cancel booking" }, { status: 500 });
  }
}
