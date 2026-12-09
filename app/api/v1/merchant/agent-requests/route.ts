import { NextResponse } from "next/server";
import { isSupabaseConfigured, supaSelect } from "@/lib/supabase";

export async function GET(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ requests: [] });
  }
  const { searchParams } = new URL(request.url);
  const businessId = searchParams.get("business_id");
  const tool = searchParams.get("tool");
  const filters: Record<string, string> = {};
  if (businessId) filters.business_id = businessId;
  if (tool) filters.tool_name = tool;
  try {
    const rows = await supaSelect("agent_requests", {
      filters,
      order: "created_at.desc",
      limit: 50,
    });
    return NextResponse.json({ requests: rows });
  } catch (err) {
    console.error("agent requests list failed:", err);
    return NextResponse.json({ error: "Could not list requests" }, { status: 500 });
  }
}
