import seedRows from "@/lib/data/businesses.json";
import { isSupabaseConfigured, supaSelect } from "@/lib/supabase";
import type {
  Business,
  BusinessAttributes,
  InfoSource,
  MenuItem,
  VerificationStatus,
} from "@/lib/types";

interface SeedRow {
  id: string;
  name: string;
  name_ko: string | null;
  category: string;
  area: string;
  address: string;
  phone: string | null;
  image_url: string | null;
  descriptions: Record<string, string>;
  short_descriptions: Record<string, string>;
  attributes: {
    english_menu: boolean | null;
    foreign_card: boolean | null;
    tax_refund: boolean | null;
    supported_languages: string[];
    reservation_available: boolean;
    price_min: number | null;
    price_max: number | null;
    business_hours: string | null;
    closed_days: string | null;
  };
  menus: { name: string; name_en: string | null; price: number | null }[];
  sources: {
    field_name: string;
    source_type: string;
    source_url?: string | null;
    verification_status: VerificationStatus;
    verified_at: string | null;
  }[];
  verification_status: VerificationStatus;
  last_verified_at: string | null;
}

function pickText(map: Record<string, string>, language: string): string {
  return map[language] ?? map.en ?? Object.values(map)[0] ?? "";
}

function mapSeedRow(row: SeedRow, language: string): Business {
  const a = row.attributes;
  const attributes: BusinessAttributes = {
    englishMenu: a.english_menu,
    foreignCard: a.foreign_card,
    taxRefund: a.tax_refund,
    supportedLanguages: a.supported_languages,
    reservationAvailable: a.reservation_available,
    priceMin: a.price_min,
    priceMax: a.price_max,
    businessHours: a.business_hours,
    closedDays: a.closed_days,
  };
  const menus: MenuItem[] = row.menus.map((m) => ({
    name: m.name,
    nameEn: m.name_en,
    price: m.price,
    currency: "KRW",
  }));
  const sources: InfoSource[] = row.sources.map((s) => ({
    fieldName: s.field_name,
    sourceType: s.source_type,
    sourceUrl: s.source_url ?? null,
    verificationStatus: s.verification_status,
    verifiedAt: s.verified_at,
  }));
  return {
    id: row.id,
    name: row.name,
    nameKo: row.name_ko,
    category: row.category,
    area: row.area,
    address: row.address,
    phone: row.phone,
    imageUrl: row.image_url,
    description: pickText(row.descriptions, language),
    shortDescription: pickText(row.short_descriptions, language),
    attributes,
    menus,
    sources,
    verificationStatus: row.verification_status,
    lastVerifiedAt: row.last_verified_at,
    redtableRstrId: null,
  };
}

type Row = Record<string, unknown>;
const str = (v: unknown): string | null =>
  typeof v === "string" ? v : v == null ? null : String(v);
const bool = (v: unknown): boolean | null =>
  typeof v === "boolean" ? v : null;
const num = (v: unknown): number | null =>
  typeof v === "number" ? v : v == null ? null : Number(v);

async function listFromSupabase(language: string): Promise<Business[] | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const [bizRows, trRows, attrRows, menuRows, srcRows] = await Promise.all([
      supaSelect("businesses", { filters: { is_active: "true" }, limit: 200 }),
      supaSelect("business_translations", { limit: 500 }),
      supaSelect("business_attributes", { limit: 500 }),
      supaSelect("menus", { limit: 1000 }),
      supaSelect("information_sources", { limit: 1000 }),
    ]);
    if (bizRows.length === 0) return null;
    const trByBiz = new Map<string, Row[]>();
    const attrByBiz = new Map<string, Row>();
    const menusByBiz = new Map<string, Row[]>();
    const srcByBiz = new Map<string, Row[]>();
    for (const r of trRows) {
      const k = str(r.business_id) ?? "";
      if (!trByBiz.has(k)) trByBiz.set(k, []);
      trByBiz.get(k)!.push(r);
    }
    for (const r of attrRows) attrByBiz.set(str(r.business_id) ?? "", r);
    for (const r of menuRows) {
      const k = str(r.business_id) ?? "";
      if (!menusByBiz.has(k)) menusByBiz.set(k, []);
      menusByBiz.get(k)!.push(r);
    }
    for (const r of srcRows) {
      const k = str(r.business_id) ?? "";
      if (!srcByBiz.has(k)) srcByBiz.set(k, []);
      srcByBiz.get(k)!.push(r);
    }
    return bizRows.map((b) => {
      const id = str(b.id) ?? "";
      const trs = trByBiz.get(id) ?? [];
      const desc: Record<string, string> = {};
      const short: Record<string, string> = {};
      for (const t of trs) {
        const lang = str(t.language) ?? "en";
        if (t.description) desc[lang] = String(t.description);
        if (t.short_description) short[lang] = String(t.short_description);
      }
      const at = attrByBiz.get(id) ?? {};
      const attributes: BusinessAttributes = {
        englishMenu: bool(at.english_menu),
        foreignCard: bool(at.foreign_card),
        taxRefund: bool(at.tax_refund),
        supportedLanguages: Array.isArray(at.supported_languages)
          ? (at.supported_languages as string[])
          : [],
        reservationAvailable: at.reservation_available === true,
        priceMin: num(at.price_min),
        priceMax: num(at.price_max),
        businessHours: str(at.business_hours),
        closedDays: str(at.closed_days),
      };
      const menus: MenuItem[] = (menusByBiz.get(id) ?? []).map((m) => ({
        id: str(m.id) ?? undefined,
        name: String(m.name ?? ""),
        nameEn: str(m.name_en),
        price: num(m.price),
        currency: str(m.currency) ?? "KRW",
      }));
      const sources: InfoSource[] = (srcByBiz.get(id) ?? []).map((s) => ({
        fieldName: String(s.field_name ?? ""),
        sourceType: String(s.source_type ?? ""),
        sourceUrl: str(s.source_url),
        verificationStatus: (str(s.verification_status) ??
          "UNVERIFIED") as VerificationStatus,
        verifiedAt: str(s.verified_at),
      }));
      const verifiedCount = sources.filter(
        (s) => s.verificationStatus === "VERIFIED",
      ).length;
      return {
        id,
        name: String(b.name ?? ""),
        nameKo: str(b.name_ko),
        category: String(b.category ?? ""),
        area: String(b.area ?? ""),
        address: String(b.address ?? ""),
        phone: str(b.phone),
        imageUrl: str(b.image_url),
        description: pickText(desc, language),
        shortDescription: pickText(short, language),
        attributes,
        menus,
        sources,
        verificationStatus:
          verifiedCount > 0 ? "VERIFIED" : "UNVERIFIED",
        lastVerifiedAt: str(b.updated_at),
        redtableRstrId: num(b.redtable_rstr_id),
      };
    });
  } catch {
    return null;
  }
}

export interface BusinessFilters {
  area?: string;
  category?: string;
  language?: string;
}

export async function listBusinesses(
  filters: BusinessFilters = {},
): Promise<Business[]> {
  const language = filters.language ?? "en";
  const remote = await listFromSupabase(language);
  const all =
    remote ?? (seedRows as SeedRow[]).map((r) => mapSeedRow(r, language));
  return all.filter(
    (b) =>
      (!filters.area || b.area === filters.area) &&
      (!filters.category || b.category === filters.category),
  );
}

export async function getBusiness(
  id: string,
  language = "en",
): Promise<Business | null> {
  const all = await listBusinesses({ language });
  return all.find((b) => b.id === id) ?? null;
}

export interface SearchIntent {
  category?: string;
  area?: string;
  englishMenu?: boolean;
  foreignCard?: boolean;
  priceMax?: number | null;
  query?: string;
  language?: string;
}

export async function searchBusinesses(
  intent: SearchIntent,
): Promise<{ business: Business; score: number; reasons: string[] }[]> {
  const all = await listBusinesses({ language: intent.language ?? "en" });
  const q = (intent.query ?? "").toLowerCase();
  const queryWords = q.split(/[^a-z0-9가-힣]+/i).filter((w) => w.length > 2);
  const results: { business: Business; score: number; reasons: string[] }[] =
    [];
  for (const b of all) {
    if (intent.area && b.area !== intent.area) continue;
    if (intent.category && b.category !== intent.category) continue;
    if (intent.englishMenu && b.attributes.englishMenu !== true) continue;
    if (intent.foreignCard && b.attributes.foreignCard !== true) continue;
    if (
      intent.priceMax != null &&
      b.attributes.priceMin != null &&
      b.attributes.priceMin > intent.priceMax
    )
      continue;
    let score = 0;
    const reasons: string[] = [];
    if (intent.category) {
      score += 3;
      reasons.push(`Matches category: ${b.category}.`);
    }
    if (intent.area) {
      score += 3;
      reasons.push(`Located in ${b.area}.`);
    }
    if (intent.englishMenu && b.attributes.englishMenu === true) {
      score += 2;
      reasons.push("Offers an English menu.");
    }
    if (intent.foreignCard && b.attributes.foreignCard === true) {
      score += 2;
      reasons.push("Accepts international cards.");
    }
    if (b.verificationStatus === "VERIFIED") score += 1;
    if (b.attributes.reservationAvailable) score += 1;
    const haystack =
      `${b.name} ${b.description} ${b.shortDescription} ${b.category} ${b.area} ${b.menus.map((m) => `${m.name} ${m.nameEn ?? ""}`).join(" ")}`.toLowerCase();
    for (const w of queryWords) {
      if (haystack.includes(w)) score += 1;
    }
    results.push({ business: b, score, reasons });
  }
  results.sort((a, b) => b.score - a.score);
  return results;
}
