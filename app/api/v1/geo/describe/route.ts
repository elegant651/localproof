import { NextResponse } from "next/server";
import { z } from "zod";
import { getBusiness } from "@/lib/businesses";
import { generateDescription } from "@/lib/geo";

const bodySchema = z.object({
  business_id: z.string().min(1),
  language: z.string().default("en"),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const business = await getBusiness(parsed.data.business_id);
  if (!business) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }
  const { text, provider } = await generateDescription(
    business,
    parsed.data.language,
  );
  return NextResponse.json({
    business_id: business.id,
    language: parsed.data.language,
    description: text,
    provider,
    note: "Draft content — merchant review required before publishing.",
  });
}
