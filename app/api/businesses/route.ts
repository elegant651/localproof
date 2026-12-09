import { NextResponse } from "next/server";
import { listBusinesses } from "@/lib/businesses";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const businesses = await listBusinesses({
    area: searchParams.get("area") ?? undefined,
    category: searchParams.get("category") ?? undefined,
    language: searchParams.get("lang") ?? "en",
  });
  return NextResponse.json({ businesses });
}
