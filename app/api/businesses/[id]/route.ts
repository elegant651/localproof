import { NextResponse } from "next/server";
import { getBusiness } from "@/lib/businesses";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const business = await getBusiness(id, searchParams.get("lang") ?? "en");
  if (!business) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }
  return NextResponse.json({ business });
}
