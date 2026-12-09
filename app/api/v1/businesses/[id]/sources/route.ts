import { NextResponse } from "next/server";
import { getBusiness } from "@/lib/businesses";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const business = await getBusiness(id);
  if (!business) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }
  return NextResponse.json({
    business_id: id,
    verification_status: business.verificationStatus,
    last_verified_at: business.lastVerifiedAt,
    sources: business.sources,
  });
}
