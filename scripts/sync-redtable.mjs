// One-time bulk import of RedTable Busan food data for verified-data cross-checks.
// The API is list-only (no working filters, fixed 1000 rows/page) and flaky,
// so this pages through restaurants + operating info with retries, upserts
// into the redtable_* tables, then links businesses by Korean name
// (+phone tiebreak). Full sync is ~100 pages.
// Usage: node scripts/sync-redtable.mjs [--dry-run] [--max-pages N] [--limit N]
// Needs VERIFY_DATA_API_KEY + Supabase keys in .env.local (dry-run skips writes).
// Test hook: REDTABLE_FIXTURE_DIR with rstr-p<pageNo>.json / oprt-p<pageNo>.json.
import { existsSync, readFileSync } from "fs";
import { join } from "path";

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
let MAX_PAGES = Infinity;
const mpIdx = args.findIndex((a) => a === "--max-pages" || a.startsWith("--max-pages="));
if (mpIdx >= 0) {
  const raw = args[mpIdx].includes("=") ? args[mpIdx].split("=")[1] : args[mpIdx + 1];
  MAX_PAGES = Number(raw) || Infinity;
}
let LIMIT = Infinity;
const limIdx = args.findIndex((a) => a === "--limit" || a.startsWith("--limit="));
if (limIdx >= 0) {
  const raw = args[limIdx].includes("=") ? args[limIdx].split("=")[1] : args[limIdx + 1];
  LIMIT = Number(raw) || Infinity;
}
const FIXTURE_DIR = process.env.REDTABLE_FIXTURE_DIR || null;

const env = Object.fromEntries(
  readFileSync(".env.local", "utf-8")
    .split("\n")
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).trim()];
    }),
);
const API_KEY = env.VERIFY_DATA_API_KEY;
if (!API_KEY) throw new Error("Set VERIFY_DATA_API_KEY in .env.local");
const SUPA_URL = env.SUPABASE_URL;
const SUPA_KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!DRY && (!SUPA_URL || !SUPA_KEY))
  throw new Error("Supabase keys required in .env.local (or use --dry-run)");

const BASE = "https://busan-food.openapi.redtable.global";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchPage(path, pageNo, tries = 4) {
  if (FIXTURE_DIR) {
    const name = path === "/api/rstr" ? "rstr" : "oprt";
    const f = join(FIXTURE_DIR, `${name}-p${pageNo}.json`);
    if (!existsSync(f)) return { rows: [], total: 0 };
    const j = JSON.parse(readFileSync(f, "utf-8"));
    const body = Array.isArray(j.body) ? j.body : [];
    return { rows: body, total: Number(j.header?.totalCount) || body.length };
  }
  const url = `${BASE}${path}?serviceKey=${encodeURIComponent(API_KEY)}&pageNo=${pageNo}&numOfRows=1000`;
  let lastErr = null;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
      const j = await res.json();
      if (j?.header?.resultCode !== "00")
        throw new Error(`API ${j?.header?.resultCode}: ${j?.header?.resultMsg}`);
      return { rows: Array.isArray(j.body) ? j.body : [], total: Number(j.header.totalCount) || 0 };
    } catch (err) {
      lastErr = err;
      console.log(`  page ${pageNo} attempt ${i + 1} failed: ${String(err?.message ?? err).slice(0, 120)}`);
      await sleep(5000 * (i + 1));
    }
  }
  throw lastErr;
}

const toNum = (v) =>
  v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v);

const trRestaurant = (r) => {
  const id = Number(r.RSTR_ID);
  if (!Number.isFinite(id) || !r.RSTR_NM) return null;
  return {
    rstr_id: id,
    name: r.RSTR_NM,
    road_address: r.RSTR_RDNMADR ?? null,
    lot_address: r.RSTR_LNNO_ADRES ?? null,
    lat: toNum(r.RSTR_LA),
    lng: toNum(r.RSTR_LO),
    tel: r.RSTR_TELNO ?? null,
    category: r.BSNS_STATM_BZCND_NM ?? null,
    license: r.BSNS_LCNC_NM ?? null,
    intro: r.RSTR_INTRCN_CONT ?? null,
  };
};

const trOperating = (r) => {
  const id = Number(r.RSTR_ID);
  if (!Number.isFinite(id)) return null;
  const seats = toNum(r.SEAT_CNT);
  return {
    rstr_id: id,
    area: r.AREA_NM ?? null,
    seat_count: seats === null ? null : Math.trunc(seats),
    parking_yn: r.PRKG_POS_YN ?? null,
    wifi_yn: r.WIFI_OFR_YN ?? null,
    foreign_menu_yn: r.FGGG_MENU_OFR_YN ?? null,
    closed_days: r.RESTDY_INFO_CN ?? null,
    business_hours: r.BSNS_TM_CN ?? null,
    reservation_method: r.RSRV_MTHD_NM ?? null,
    homepage_url: r.HMPG_URL ?? null,
    rep_menu: r.REPRSNT_MENU_NM ?? null,
  };
};

const supa = async (method, path, body, extraHeaders = {}) => {
  const res = await fetch(`${SUPA_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SUPA_KEY,
      Authorization: `Bearer ${SUPA_KEY}`,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok)
    throw new Error(`${method} ${path} -> ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
};

const upsertChunks = async (table, rows, size = 500) => {
  for (let i = 0; i < rows.length; i += size) {
    await supa("POST", table, rows.slice(i, i + size), {
      Prefer: "resolution=merge-duplicates,return=minimal",
    });
  }
};

async function syncDataset(label, path, table, transform, onRows, keep = null) {
  let pageNo = 1;
  let total = Infinity;
  let synced = 0;
  let sampleShown = false;
  while (pageNo <= MAX_PAGES && synced < LIMIT && (pageNo - 1) * 1000 < total) {
    const { rows, total: t } = await fetchPage(path, pageNo);
    total = t;
    if (rows.length === 0) break;
    const mapped = rows
      .map(transform)
      .filter(Boolean)
      .filter(keep ?? (() => true))
      .slice(0, Math.max(0, LIMIT - synced));
    if (!DRY && mapped.length > 0) await upsertChunks(table, mapped);
    else if (!sampleShown && mapped.length > 0) {
      console.log(`  sample ${table} row: ${JSON.stringify(mapped[0]).slice(0, 300)}`);
      sampleShown = true;
    }
    onRows?.(mapped);
    synced += mapped.length;
    console.log(`${label}: page ${pageNo} (${mapped.length} rows, total ${synced}/${total})`);
    if (rows.length < 1000) break;
    pageNo++;
    await sleep(800);
  }
  return synced;
}

const normName = (s) => (s ?? "").replace(/[\s\p{P}]/gu, "").toLowerCase();
const digits = (s) => (s ?? "").replace(/\D/g, "");

const loadBusinesses = async () => {
  if (DRY) {
    const seeds = JSON.parse(
      readFileSync(new URL("../lib/data/businesses.json", import.meta.url), "utf-8"),
    );
    return seeds.map((b) => ({ id: b.id, name_ko: b.name_ko, phone: b.phone }));
  }
  return supa("GET", "businesses?select=id,name_ko,phone&is_active=eq.true&limit=500");
};

const matchAll = (businesses, nameMap) => {
  const linked = [];
  const ambiguous = [];
  const unmatched = [];
  for (const b of businesses) {
    const cands = nameMap.get(normName(b.name_ko)) ?? [];
    if (cands.length === 0) {
      unmatched.push(b.name_ko);
      continue;
    }
    if (cands.length === 1) {
      linked.push({ id: b.id, rstr_id: cands[0].rstr_id });
      continue;
    }
    const ours = digits(b.phone);
    const telHit = cands.filter((c) => {
      const t = digits(c.tel);
      return ours && t && (ours === t || ours.endsWith(t) || t.endsWith(ours));
    });
    if (telHit.length === 1) linked.push({ id: b.id, rstr_id: telHit[0].rstr_id });
    else ambiguous.push(`${b.name_ko} (${cands.length} candidates)`);
  }
  return { linked, ambiguous, unmatched };
};

console.log(`RedTable sync${DRY ? " (dry run, no writes)" : ""} — key ${API_KEY ? "set" : "MISSING"}`);
const nameMap = new Map();
const idSet = new Set();
const addNames = (rows) => {
  for (const r of rows) {
    const k = normName(r.name);
    if (!k) continue;
    if (!nameMap.has(k)) nameMap.set(k, []);
    nameMap.get(k).push({ rstr_id: r.rstr_id, tel: r.tel });
    idSet.add(r.rstr_id);
  }
};
const nRstr = await syncDataset("restaurants", "/api/rstr", "redtable_restaurants", trRestaurant, addNames);
const nOprt = await syncDataset("operating", "/api/rstr/oprt", "redtable_operating", trOperating, null, (r) => idSet.size === 0 || idSet.has(r.rstr_id));
console.log(`Synced ${nRstr} restaurants + ${nOprt} operating rows (${nameMap.size} unique names).`);

const businesses = await loadBusinesses();
const { linked, ambiguous, unmatched } = matchAll(businesses, nameMap);
console.log(`Match: ${linked.length} linked, ${ambiguous.length} ambiguous, ${unmatched.length} unmatched.`);
if (!DRY) {
  for (const l of linked) {
    await supa("PATCH", `businesses?id=eq.${l.id}`, { redtable_rstr_id: l.rstr_id });
  }
  console.log(`Stored ${linked.length} redtable_rstr_id links.`);
} else {
  console.log("dry-run links (sample):", JSON.stringify(linked.slice(0, 5)));
}
if (ambiguous.length > 0) console.log("ambiguous (sample):", ambiguous.slice(0, 5).join(" | "));
if (unmatched.length > 0) console.log("unmatched (sample):", unmatched.slice(0, 8).join(" | "));
console.log(DRY ? "DRY_RUN_OK" : "SYNC_OK");
