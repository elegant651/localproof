import { NextResponse } from "next/server";
import { updateBookingStatus, StoreError } from "@/lib/store";
import { updateBookingStatusSchema } from "@/lib/types";

export async function PATCH(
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
  const parsed = updateBookingStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid status", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  try {
    const booking = await updateBookingStatus(id, parsed.data.status);
    return NextResponse.json({ booking });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("update booking failed:", err);
    return NextResponse.json(
      { error: "Could not update booking" },
      { status: 500 },
    );
  }
}
