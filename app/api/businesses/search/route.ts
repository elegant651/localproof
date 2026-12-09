import { NextResponse } from "next/server";
import { searchBusinesses } from "@/lib/businesses";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const priceMax = searchParams.get("price_max");
  const results = await searchBusinesses({
    query: searchParams.get("q") ?? undefined,
    area: searchParams.get("area") ?? undefined,
    category: searchParams.get("category") ?? undefined,
    englishMenu: searchParams.get("english_menu") === "true" || undefined,
    foreignCard: searchParams.get("foreign_card") === "true" || undefined,
    priceMax: priceMax ? Number(priceMax) : null,
    language: searchParams.get("lang") ?? "en",
  });
  return NextResponse.json({
    results: results.slice(0, 12).map((r) => ({
      business: r.business,
      score: r.score,
      reasons: r.reasons,
    })),
  });
}
