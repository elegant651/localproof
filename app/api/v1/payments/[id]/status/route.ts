import { NextResponse } from "next/server";
import { getPayment } from "@/lib/store";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const payment = await getPayment(id);
  if (!payment) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }
  return NextResponse.json({
    payment_id: id,
    status: payment.status,
    transaction_signature: payment.transactionSignature,
    confirmed_at: payment.confirmedAt,
  });
}
