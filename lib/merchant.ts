import "server-only";
import { z } from "zod";
import {
  isSupabaseConfigured,
  supaInsert,
  supaSelect,
  supaUpdate,
} from "@/lib/supabase";
import { StoreError } from "@/lib/store";

/** Merchant writes require Supabase; the JSON seed is read-only. */
function requireSupabase(): void {
  if (!isSupabaseConfigured()) {
    throw new StoreError(
      "Merchant management requires Supabase configuration",
      501,
    );
  }
}

export const createBusinessSchema = z.object({
  name: z.string().min(1).max(200),
  nameKo: z.string().max(200).optional(),
  category: z.string().min(1).max(50),
  area: z.string().min(1).max(50),
  address: z.string().min(1).max(500),
  phone: z.string().max(50).optional(),
  website: z.string().url().optional().or(z.literal("")),
  imageUrl: z.string().url().optional().or(z.literal("")),
  description: z.string().max(2000).optional(),
});

export const updateBusinessSchema = createBusinessSchema.partial();

export const attributesSchema = z.object({
  englishMenu: z.boolean().nullable().optional(),
  foreignCard: z.boolean().nullable().optional(),
  taxRefund: z.boolean().nullable().optional(),
  supportedLanguages: z.array(z.string().max(10)).max(20).optional(),
  reservationAvailable: z.boolean().optional(),
  priceMin: z.number().int().min(0).nullable().optional(),
  priceMax: z.number().int().min(0).nullable().optional(),
  businessHours: z.string().max(200).nullable().optional(),
  closedDays: z.string().max(200).nullable().optional(),
});

export const menuSchema = z.object({
  name: z.string().min(1).max(200),
  nameEn: z.string().max(200).nullable().optional(),
  description: z.string().max(1000).optional(),
  price: z.number().int().min(0).nullable().optional(),
});

export async function createBusiness(
  input: z.infer<typeof createBusinessSchema>,
): Promise<Record<string, unknown>> {
  requireSupabase();
  const row = await supaInsert("businesses", {
    name: input.name,
    name_ko: input.nameKo ?? null,
    category: input.category,
    area: input.area,
    address: input.address,
    phone: input.phone ?? null,
    website: input.website || null,
    image_url: input.imageUrl || null,
  });
  const id = String(row.id);
  await supaInsert("business_attributes", { business_id: id });
  if (input.description) {
    await supaInsert("business_translations", {
      business_id: id,
      language: "en",
      description: input.description,
      short_description: input.description.slice(0, 160),
    });
  }
  return row;
}

export async function updateBusiness(
  id: string,
  input: z.infer<typeof updateBusinessSchema>,
): Promise<Record<string, unknown>> {
  requireSupabase();
  const existing = await supaSelect("businesses", { filters: { id } });
  if (existing.length === 0) throw new StoreError("Business not found", 404);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.name !== undefined) patch.name = input.name;
  if (input.nameKo !== undefined) patch.name_ko = input.nameKo;
  if (input.category !== undefined) patch.category = input.category;
  if (input.area !== undefined) patch.area = input.area;
  if (input.address !== undefined) patch.address = input.address;
  if (input.phone !== undefined) patch.phone = input.phone;
  if (input.website !== undefined) patch.website = input.website || null;
  if (input.imageUrl !== undefined) patch.image_url = input.imageUrl || null;
  const row = await supaUpdate("businesses", id, patch);
  if (input.description !== undefined) {
    const tr = await supaSelect("business_translations", {
      filters: { business_id: id },
    });
    const enRow = tr.find((r) => r.language === "en");
    const payload = {
      description: input.description,
      short_description: input.description.slice(0, 160),
    };
    if (enRow) {
      await supaUpdate("business_translations", String(enRow.id), payload);
    } else {
      await supaInsert("business_translations", {
        business_id: id,
        language: "en",
        ...payload,
      });
    }
  }
  return row;
}

export async function updateAttributes(
  businessId: string,
  input: z.infer<typeof attributesSchema>,
): Promise<Record<string, unknown>> {
  requireSupabase();
  const existing = await supaSelect("business_attributes", {
    filters: { business_id: businessId },
  });
  const map: Record<string, string> = {
    englishMenu: "english_menu",
    foreignCard: "foreign_card",
    taxRefund: "tax_refund",
    supportedLanguages: "supported_languages",
    reservationAvailable: "reservation_available",
    priceMin: "price_min",
    priceMax: "price_max",
    businessHours: "business_hours",
    closedDays: "closed_days",
  };
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined && map[k]) payload[map[k]] = v;
  }
  if (existing.length === 0) {
    return supaInsert("business_attributes", {
      business_id: businessId,
      ...payload,
    });
  }
  return supaUpdate("business_attributes", String(existing[0].id), payload);
}

export async function addMenu(
  businessId: string,
  input: z.infer<typeof menuSchema>,
): Promise<Record<string, unknown>> {
  requireSupabase();
  const biz = await supaSelect("businesses", { filters: { id: businessId } });
  if (biz.length === 0) throw new StoreError("Business not found", 404);
  return supaInsert("menus", {
    business_id: businessId,
    name: input.name,
    name_en: input.nameEn ?? null,
    description: input.description ?? null,
    price: input.price ?? null,
    currency: "KRW",
  });
}

export async function deleteMenu(
  businessId: string,
  menuId: string,
): Promise<void> {
  requireSupabase();
  const rows = await supaSelect("menus", { filters: { id: menuId } });
  const row = rows[0];
  if (!row || String(row.business_id) !== businessId) {
    throw new StoreError("Menu not found", 404);
  }
  // REST delete via direct fetch (supa helper has no delete yet).
  const { getServerEnv } = await import("@/lib/env");
  const env = getServerEnv();
  const res = await fetch(
    `${env.SUPABASE_URL}/rest/v1/menus?id=eq.${menuId}`,
    {
      method: "DELETE",
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY!,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      },
    },
  );
  if (!res.ok) throw new StoreError(`Delete failed: ${res.status}`, 500);
}
