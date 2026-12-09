import { NextResponse } from "next/server";
import {
  attributesSchema,
  updateAttributes,
  updateBusiness,
  updateBusinessSchema,
} from "@/lib/merchant";
import { StoreError } from "@/lib/store";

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
  const raw = body as Record<string, unknown>;
  // Split profile fields from tourist attributes; either may be present.
  const { attributes, ...profile } = raw;
  try {
    let business: unknown = null;
    if (Object.keys(profile).length > 0) {
      const parsed = updateBusinessSchema.safeParse(profile);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid profile", details: parsed.error.flatten() },
          { status: 400 },
        );
      }
      business = await updateBusiness(id, parsed.data);
    }
    if (attributes !== undefined) {
      const parsed = attributesSchema.safeParse(attributes);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid attributes", details: parsed.error.flatten() },
          { status: 400 },
        );
      }
      await updateAttributes(id, parsed.data);
    }
    if (!business) {
      const { getBusiness } = await import("@/lib/businesses");
      business = await getBusiness(id);
    }
    return NextResponse.json({ business });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("merchant update business failed:", err);
    return NextResponse.json({ error: "Could not update business" }, { status: 500 });
  }
}
