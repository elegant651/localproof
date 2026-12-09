import "server-only";

/**
 * Minimal in-memory idempotency for v1 transaction APIs. Keyed by the
 * client-supplied Idempotency-Key header; entries expire after 24h.
 * Best-effort for single-instance MVP (use Redis/DB for multi-instance).
 */
interface Entry {
  status: number;
  body: unknown;
  expiresAt: number;
}

const store = new Map<string, Entry>();

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 5000;

export function idempotencyKeyFor(request: Request): string | null {
  const key = request.headers.get("Idempotency-Key");
  if (!key || key.length > 128) return null;
  return `${request.method} ${new URL(request.url).pathname} ${key}`;
}

export function getIdempotent(key: string): Entry | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    store.delete(key);
    return null;
  }
  return entry;
}

export function setIdempotent(key: string, status: number, body: unknown): void {
  if (store.size >= MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest) store.delete(oldest);
  }
  store.set(key, { status, body, expiresAt: Date.now() + TTL_MS });
}
