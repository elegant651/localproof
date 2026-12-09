import "server-only";
import { isSupabaseConfigured, supaSelect } from "@/lib/supabase";
import type { Business } from "@/lib/types";

/**
 * External cross-checks from the RedTable Busan food open API.
 * Served from the local sync cache (redtable_* tables) — the slow
 * list-only API is never hit during a paid request. Returns null when
 * unconfigured, unsynced, or unmatched; never throws.
 */

export interface ExternalCheck {
  field: string;
  ours: unknown;
  theirs: unknown;
  verdict: "match" | "mismatch" | "unknown";
}

export interface ExternalVerification {
  source: "redtable";
  rstr_id: number;
  matched_name: string;
  checks: ExternalCheck[];
  detail: Record<string, unknown>;
}

type Row = Record<string, unknown>;
const str = (v: unknown): string | null =>
  typeof v === "string" ? v : v == null ? null : String(v);
const numOrNull = (v: unknown): number | null =>
  typeof v === "number" ? v : v == null || v === "" ? null : Number(v);

const normText = (s: string | null): string | null =>
  s == null ? null : s.replace(/\s+/g, "").toLowerCase() || null;
const digits = (s: string | null): string | null => {
  const d = (s ?? "").replace(/\D/g, "");
  return d || null;
};
const yn = (v: unknown): boolean | null =>
  v === "Y" ? true : v === "N" ? false : null;

function compare(
  field: string,
  ours: unknown,
  theirs: unknown,
  equal: (a: string, b: string) => boolean = (a, b) => a === b,
): ExternalCheck {
  const a = ours == null || ours === "" ? null : String(ours);
  const b = theirs == null || theirs === "" ? null : String(theirs);
  if (a === null || b === null) return { field, ours, theirs, verdict: "unknown" };
  return { field, ours, theirs, verdict: equal(a, b) ? "match" : "mismatch" };
}

export async function getExternalVerification(
  business: Business,
): Promise<ExternalVerification | null> {
  if (!isSupabaseConfigured() || business.redtableRstrId == null) return null;
  try {
    const id = String(business.redtableRstrId);
    const [rRows, oRows] = await Promise.all([
      supaSelect("redtable_restaurants", { filters: { rstr_id: id }, limit: 1 }),
      supaSelect("redtable_operating", { filters: { rstr_id: id }, limit: 1 }),
    ]);
    const r: Row | undefined = rRows[0];
    if (!r) return null;
    const o: Row = oRows[0] ?? {};

    const checks: ExternalCheck[] = [
      compare("name", normText(business.nameKo), normText(str(r.name))),
      {
        field: "phone",
        ours: business.phone,
        theirs: str(r.tel),
        verdict: (() => {
          const a = digits(business.phone);
          const b = digits(str(r.tel));
          if (!a || !b) return "unknown" as const;
          return a === b || a.endsWith(b) || b.endsWith(a) ? "match" : "mismatch";
        })(),
      },
      compare(
        "business_hours",
        normText(business.attributes.businessHours),
        normText(str(o.business_hours)),
      ),
      compare(
        "closed_days",
        normText(business.attributes.closedDays),
        normText(str(o.closed_days)),
      ),
      {
        field: "foreign_menu",
        ours: business.attributes.englishMenu,
        theirs: yn(o.foreign_menu_yn),
        verdict: (() => {
          const a = business.attributes.englishMenu;
          const b = yn(o.foreign_menu_yn);
          if (a === null || b === null) return "unknown" as const;
          return a === b ? "match" : "mismatch";
        })(),
      },
    ];

    return {
      source: "redtable",
      rstr_id: business.redtableRstrId,
      matched_name: str(r.name) ?? "",
      checks,
      detail: {
        road_address: str(r.road_address),
        lot_address: str(r.lot_address),
        lat: numOrNull(r.lat),
        lng: numOrNull(r.lng),
        category: str(r.category),
        seats: numOrNull(o.seat_count),
        parking: yn(o.parking_yn),
        wifi: yn(o.wifi_yn),
        reservation_method: str(o.reservation_method),
        homepage_url: str(o.homepage_url),
        rep_menu: str(o.rep_menu),
        intro: str(r.intro),
        synced_at: str(r.synced_at),
      },
    };
  } catch {
    return null;
  }
}
