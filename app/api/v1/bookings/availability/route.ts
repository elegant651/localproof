import { NextResponse } from "next/server";
import { z } from "zod";
import { getBusiness } from "@/lib/businesses";

const schema = z.object({
  business_id: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  party_size: z.number().int().min(1).max(30),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const { business_id, party_size } = parsed.data;
  const business = await getBusiness(business_id);
  if (!business) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }
  // MVP: merchant-approval model — no live seat inventory. Distinguish
  // requestable (approval flow) from instantly confirmable (none yet).
  if (!business.attributes.reservationAvailable) {
    return NextResponse.json({
      available: false,
      requestable: false,
      instant_confirmation: false,
      reason: `${business.name} is walk-in only.`,
    });
  }
  if (party_size > 20) {
    return NextResponse.json({
      available: false,
      requestable: false,
      instant_confirmation: false,
      reason: "Parties over 20 must contact the merchant directly.",
    });
  }
  return NextResponse.json({
    available: true,
    requestable: true,
    instant_confirmation: false,
    reason: `${business.name} accepts reservation requests; the merchant confirms each request.`,
  });
}
