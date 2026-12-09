import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import {
  isSupabaseConfigured,
  supaInsert,
  supaSelect,
  supaUpdate,
} from "@/lib/supabase";
import type {
  Booking,
  BookingStatus,
  CreateBookingInput,
  Payment,
  PaymentStatus,
  RecommendationEvent,
} from "@/lib/types";

const STORE_PATH = path.join(process.cwd(), ".data", "store.json");

interface FileStore {
  bookings: Booking[];
  payments: Payment[];
  events: RecommendationEvent[];
}

// Serialize file writes within the process to avoid lost updates.
let writeQueue: Promise<void> = Promise.resolve();

async function readFileStore(): Promise<FileStore> {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<FileStore>;
    return {
      bookings: parsed.bookings ?? [],
      payments: parsed.payments ?? [],
      events: parsed.events ?? [],
    };
  } catch {
    return { bookings: [], payments: [], events: [] };
  }
}

async function mutateFileStore<T>(fn: (s: FileStore) => T): Promise<T> {
  let result!: T;
  const run = writeQueue.then(async () => {
    const store = await readFileStore();
    result = fn(store);
    await fs.mkdir(path.dirname(STORE_PATH), { recursive: true });
    await fs.writeFile(STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
  });
  writeQueue = run.catch(() => {});
  await run;
  return result;
}

const VALID_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  PENDING: ["CONFIRMED", "REJECTED", "CANCELLED", "EXPIRED"],
  CONFIRMED: ["PAID", "CANCELLED", "EXPIRED"],
  REJECTED: [],
  CANCELLED: [],
  EXPIRED: [],
  PAID: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
};

export class StoreError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type Row = Record<string, unknown>;

function bookingFromRow(r: Row): Booking {
  return {
    id: String(r.id),
    businessId: String(r.business_id),
    customerName: String(r.customer_name ?? ""),
    customerEmail: (r.customer_email as string | null) ?? null,
    bookingDate: String(r.booking_date),
    bookingTime: String(r.booking_time).slice(0, 5),
    partySize: Number(r.party_size),
    specialRequests: (r.special_requests as string | null) ?? null,
    status: r.status as BookingStatus,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function paymentFromRow(r: Row): Payment {
  return {
    id: String(r.id),
    bookingId: String(r.booking_id),
    amount: Number(r.amount),
    currency: String(r.currency ?? "USDC"),
    tokenMint: String(r.token_mint),
    merchantWallet: String(r.merchant_wallet),
    customerWallet: (r.customer_wallet as string | null) ?? null,
    transactionSignature: (r.transaction_signature as string | null) ?? null,
    status: r.status as PaymentStatus,
    confirmedAt: (r.confirmed_at as string | null) ?? null,
    expiresAt: (r.expires_at as string | null) ?? null,
    createdAt: String(r.created_at),
  };
}

// ---------- Bookings ----------

export async function createBooking(
  input: CreateBookingInput,
): Promise<Booking> {
  if (isSupabaseConfigured()) {
    const row = await supaInsert("bookings", {
      business_id: input.businessId,
      customer_name: input.customerName,
      customer_email: input.customerEmail || null,
      booking_date: input.bookingDate,
      booking_time: input.bookingTime,
      party_size: input.partySize,
      special_requests: input.specialRequests || null,
      status: "PENDING",
    });
    return bookingFromRow(row);
  }
  const now = new Date().toISOString();
  const booking: Booking = {
    id: randomUUID(),
    businessId: input.businessId,
    customerName: input.customerName,
    customerEmail: input.customerEmail || null,
    bookingDate: input.bookingDate,
    bookingTime: input.bookingTime,
    partySize: input.partySize,
    specialRequests: input.specialRequests || null,
    status: "PENDING",
    createdAt: now,
    updatedAt: now,
  };
  await mutateFileStore((s) => {
    s.bookings.push(booking);
  });
  return booking;
}

export async function getBooking(id: string): Promise<Booking | null> {
  if (isSupabaseConfigured()) {
    const rows = await supaSelect("bookings", { filters: { id } });
    return rows.length ? bookingFromRow(rows[0]) : null;
  }
  const store = await readFileStore();
  return store.bookings.find((b) => b.id === id) ?? null;
}

export async function listBookings(filter: {
  businessId?: string;
  status?: BookingStatus;
  ids?: string[];
} = {}): Promise<Booking[]> {
  if (isSupabaseConfigured()) {
    const filters: Record<string, string> = {};
    if (filter.businessId) filters.business_id = filter.businessId;
    if (filter.status) filters.status = filter.status;
    const rows = await supaSelect("bookings", {
      filters,
      order: "created_at.desc",
      limit: 200,
    });
    let out = rows.map(bookingFromRow);
    if (filter.ids) {
      const set = new Set(filter.ids);
      out = out.filter((b) => set.has(b.id));
    }
    return out;
  }
  const store = await readFileStore();
  return store.bookings
    .filter(
      (b) =>
        (!filter.businessId || b.businessId === filter.businessId) &&
        (!filter.status || b.status === filter.status) &&
        (!filter.ids || filter.ids.includes(b.id)),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function updateBookingStatus(
  id: string,
  status: BookingStatus,
): Promise<Booking> {
  if (isSupabaseConfigured()) {
    const current = await getBooking(id);
    if (!current) throw new StoreError("Booking not found", 404);
    if (!VALID_TRANSITIONS[current.status].includes(status)) {
      throw new StoreError(
        `Cannot change booking from ${current.status} to ${status}`,
        409,
      );
    }
    const row = await supaUpdate("bookings", id, {
      status,
      updated_at: new Date().toISOString(),
    });
    return bookingFromRow(row);
  }
  return mutateFileStore((s) => {
    const booking = s.bookings.find((b) => b.id === id);
    if (!booking) throw new StoreError("Booking not found", 404);
    if (!VALID_TRANSITIONS[booking.status].includes(status)) {
      throw new StoreError(
        `Cannot change booking from ${booking.status} to ${status}`,
        409,
      );
    }
    booking.status = status;
    booking.updatedAt = new Date().toISOString();
    return { ...booking };
  });
}

// ---------- Payments ----------

export interface CreatePaymentInput {
  bookingId: string;
  amount: number;
  tokenMint: string;
  merchantWallet: string;
  expiresInMinutes?: number;
}

export async function createPayment(
  input: CreatePaymentInput,
): Promise<Payment> {
  const existing = await getPaymentByBooking(input.bookingId);
  if (existing && ["CREATED", "PENDING"].includes(existing.status)) {
    return existing;
  }
  const expiresAt = new Date(
    Date.now() + (input.expiresInMinutes ?? 30) * 60_000,
  ).toISOString();
  if (isSupabaseConfigured()) {
    const row = await supaInsert("payments", {
      booking_id: input.bookingId,
      amount: input.amount,
      currency: "USDC",
      token_mint: input.tokenMint,
      merchant_wallet: input.merchantWallet,
      status: "CREATED",
      expires_at: expiresAt,
    });
    return paymentFromRow(row);
  }
  const now = new Date().toISOString();
  const payment: Payment = {
    id: randomUUID(),
    bookingId: input.bookingId,
    amount: input.amount,
    currency: "USDC",
    tokenMint: input.tokenMint,
    merchantWallet: input.merchantWallet,
    customerWallet: null,
    transactionSignature: null,
    status: "CREATED",
    confirmedAt: null,
    expiresAt,
    createdAt: now,
  };
  await mutateFileStore((s) => {
    s.payments.push(payment);
  });
  return payment;
}

export async function getPayment(id: string): Promise<Payment | null> {
  if (isSupabaseConfigured()) {
    const rows = await supaSelect("payments", { filters: { id } });
    return rows.length ? paymentFromRow(rows[0]) : null;
  }
  const store = await readFileStore();
  return store.payments.find((p) => p.id === id) ?? null;
}

export async function getPaymentByBooking(
  bookingId: string,
): Promise<Payment | null> {
  if (isSupabaseConfigured()) {
    const rows = await supaSelect("payments", {
      filters: { booking_id: bookingId },
      order: "created_at.desc",
      limit: 1,
    });
    return rows.length ? paymentFromRow(rows[0]) : null;
  }
  const store = await readFileStore();
  const matches = store.payments.filter((p) => p.bookingId === bookingId);
  matches.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return matches[0] ?? null;
}

export async function findPaymentBySignature(
  signature: string,
): Promise<Payment | null> {
  if (isSupabaseConfigured()) {
    const rows = await supaSelect("payments", {
      filters: { transaction_signature: signature },
      limit: 1,
    });
    return rows.length ? paymentFromRow(rows[0]) : null;
  }
  const store = await readFileStore();
  return (
    store.payments.find((p) => p.transactionSignature === signature) ?? null
  );
}

export async function updatePayment(
  id: string,
  patch: Partial<
    Pick<
      Payment,
      | "status"
      | "customerWallet"
      | "transactionSignature"
      | "confirmedAt"
    >
  >,
): Promise<Payment> {
  if (isSupabaseConfigured()) {
    const rowPatch: Row = {};
    if (patch.status !== undefined) rowPatch.status = patch.status;
    if (patch.customerWallet !== undefined)
      rowPatch.customer_wallet = patch.customerWallet;
    if (patch.transactionSignature !== undefined)
      rowPatch.transaction_signature = patch.transactionSignature;
    if (patch.confirmedAt !== undefined)
      rowPatch.confirmed_at = patch.confirmedAt;
    const row = await supaUpdate("payments", id, rowPatch);
    return paymentFromRow(row);
  }
  return mutateFileStore((s) => {
    const payment = s.payments.find((p) => p.id === id);
    if (!payment) throw new StoreError("Payment not found", 404);
    Object.assign(payment, patch);
    return { ...payment };
  });
}

export async function listPayments(filter: {
  bookingIds?: string[];
} = {}): Promise<Payment[]> {
  if (isSupabaseConfigured()) {
    const rows = await supaSelect("payments", {
      order: "created_at.desc",
      limit: 200,
    });
    let out = rows.map(paymentFromRow);
    if (filter.bookingIds) {
      const set = new Set(filter.bookingIds);
      out = out.filter((p) => set.has(p.bookingId));
    }
    return out;
  }
  const store = await readFileStore();
  return store.payments
    .filter(
      (p) =>
        !filter.bookingIds || filter.bookingIds.includes(p.bookingId),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ---------- Recommendation events ----------

export async function logRecommendationEvents(
  events: Omit<RecommendationEvent, "id" | "createdAt">[],
): Promise<void> {
  if (events.length === 0) return;
  if (isSupabaseConfigured()) {
    for (const e of events) {
      await supaInsert("recommendation_events", {
        session_id: e.sessionId,
        business_id: e.businessId,
        recommendation_rank: e.recommendationRank,
        query_category: e.queryCategory,
        language: e.language,
        booking_id: e.bookingId,
      });
    }
    return;
  }
  const now = new Date().toISOString();
  await mutateFileStore((s) => {
    for (const e of events) {
      s.events.push({ ...e, id: randomUUID(), createdAt: now });
    }
  });
}
