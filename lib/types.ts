import { z } from "zod";

export const BOOKING_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "REJECTED",
  "CANCELLED",
  "EXPIRED",
  "PAID",
  "COMPLETED",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "CREATED",
  "PENDING",
  "CONFIRMED",
  "FAILED",
  "EXPIRED",
  "REFUNDED",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const VERIFICATION_STATUSES = [
  "VERIFIED",
  "UNVERIFIED",
  "STALE",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export interface BusinessAttributes {
  englishMenu: boolean | null;
  foreignCard: boolean | null;
  taxRefund: boolean | null;
  supportedLanguages: string[];
  reservationAvailable: boolean;
  priceMin: number | null;
  priceMax: number | null;
  businessHours: string | null;
  closedDays: string | null;
}

export interface MenuItem {
  id?: string;
  name: string;
  nameEn: string | null;
  price: number | null;
  currency: string;
}

export interface InfoSource {
  fieldName: string;
  sourceType: string;
  sourceUrl: string | null;
  verificationStatus: VerificationStatus;
  verifiedAt: string | null;
}

export interface Business {
  id: string;
  name: string;
  nameKo: string | null;
  category: string;
  area: string;
  address: string;
  phone: string | null;
  imageUrl: string | null;
  description: string;
  shortDescription: string;
  attributes: BusinessAttributes;
  menus: MenuItem[];
  sources: InfoSource[];
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  redtableRstrId: number | null;
}

export interface Booking {
  id: string;
  businessId: string;
  customerName: string;
  customerEmail: string | null;
  bookingDate: string;
  bookingTime: string;
  partySize: number;
  specialRequests: string | null;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  bookingId: string;
  amount: number;
  currency: string;
  tokenMint: string;
  merchantWallet: string;
  customerWallet: string | null;
  transactionSignature: string | null;
  status: PaymentStatus;
  confirmedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface RecommendationEvent {
  id: string;
  sessionId: string;
  businessId: string;
  recommendationRank: number;
  queryCategory: string | null;
  language: string | null;
  bookingId: string | null;
  createdAt: string;
}

export const createBookingSchema = z.object({
  businessId: z.string().min(1),
  customerName: z.string().min(1).max(100),
  customerEmail: z.string().email().optional().or(z.literal("")),
  bookingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  bookingTime: z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM"),
  partySize: z.number().int().min(1).max(30),
  specialRequests: z.string().max(500).optional().default(""),
});
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const updateBookingStatusSchema = z.object({
  status: z.enum(BOOKING_STATUSES),
});
