import { NextResponse } from "next/server";
import { createBusiness, createBusinessSchema } from "@/lib/merchant";
import { StoreError } from "@/lib/store";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = createBusinessSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid business", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  try {
    const business = await createBusiness(parsed.data);
    return NextResponse.json({ business }, { status: 201 });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("merchant create business failed:", err);
    return NextResponse.json({ error: "Could not create business" }, { status: 500 });
  }
}
