import { getServerEnv } from "@/lib/env";

interface SupabaseRest {
  url: string;
  key: string;
}

function restConfig(): SupabaseRest | null {
  const env = getServerEnv();
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return { url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_ROLE_KEY };
}

/** True when Supabase is configured and should be used for reads/writes. */
export function isSupabaseConfigured(): boolean {
  return restConfig() !== null;
}

type Row = Record<string, unknown>;

/** Minimal fetch-based Supabase client (server-side, service role). No extra deps. */
export async function supaSelect(
  table: string,
  opts: { filters?: Record<string, string>; order?: string; limit?: number } = {},
): Promise<Row[]> {
  const cfg = restConfig();
  if (!cfg) throw new Error("Supabase not configured");
  const params = new URLSearchParams({ select: "*" });
  for (const [k, v] of Object.entries(opts.filters ?? {})) params.set(k, `eq.${v}`);
  if (opts.order) params.set("order", opts.order);
  if (opts.limit) params.set("limit", String(opts.limit));
  const res = await fetch(`${cfg.url}/rest/v1/${table}?${params}`, {
    headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Supabase select ${table}: ${res.status}`);
  return (await res.json()) as Row[];
}

export async function supaInsert(table: string, row: Row): Promise<Row> {
  const cfg = restConfig();
  if (!cfg) throw new Error("Supabase not configured");
  const res = await fetch(`${cfg.url}/rest/v1/${table}`, {
    method: "POST",
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(row),
  });
  if (!res.ok) throw new Error(`Supabase insert ${table}: ${res.status}`);
  const rows = (await res.json()) as Row[];
  return rows[0];
}

export async function supaUpdate(
  table: string,
  id: string,
  patch: Row,
): Promise<Row> {
  const cfg = restConfig();
  if (!cfg) throw new Error("Supabase not configured");
  const res = await fetch(`${cfg.url}/rest/v1/${table}?id=eq.${id}`, {
    method: "PATCH",
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`Supabase update ${table}: ${res.status}`);
  const rows = (await res.json()) as Row[];
  return rows[0];
}
