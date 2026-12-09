import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getBusiness, searchBusinesses } from "@/lib/businesses";
import { createBooking, getBooking, StoreError } from "@/lib/store";
import { createBookingSchema } from "@/lib/types";
import { toMultilingualMenu } from "@/lib/geo";
import { logAgentRequest } from "@/lib/agents";
import { demoBuyVerifiedData } from "@/lib/demo-pay";
import { demoPayDeposit } from "@/lib/demo-deposit";
import { SOLANA_DEVNET_ID, X402_PRODUCTS, treasuryWallet } from "@/lib/x402";

const agentId = z.string().max(200).nullish().describe("Calling agent identifier for analytics");

function text(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

async function log(
  toolName: string,
  args: unknown,
  businessId: string | null,
  status: string,
) {
  const agent =
    typeof args === "object" && args !== null
      ? ((args as Record<string, unknown>).agent_identifier as string) ?? null
      : null;
  await logAgentRequest({
    agentIdentifier: agent ?? null,
    businessId,
    toolName,
    requestPayload: args,
    responseStatus: status,
  });
}

export function buildMcpServer(origin: string): McpServer {
  const server = new McpServer(
    { name: "localproof", version: "2.0.0" },
    { capabilities: { tools: {} } },
  );

  server.registerTool(
    "search_local_businesses",
    {
      description:
        "Search verified Busan businesses by keywords, category, area, and traveler requirements. Free.",
      inputSchema: {
        query: z.string().nullish(),
        category: z.string().nullish(),
        area: z.string().nullish(),
        english_menu: z.boolean().nullish(),
        foreign_card: z.boolean().nullish(),
        price_max: z.number().nullish(),
        agent_identifier: agentId,
      },
    },
    async (args) => {
      // Normalize free-form agent input: casing, nulls, generic food words.
      const genericFood = new Set([
        "restaurant", "restaurants", "food", "dinner", "lunch", "eat", "eating",
        "place", "places", "spot", "spots",
      ]);
      const category = args.category
        ? genericFood.has(args.category.toLowerCase())
          ? undefined
          : args.category.toLowerCase()
        : undefined;
      const results = await searchBusinesses({
        query: args.query ?? undefined,
        category,
        area: args.area ? args.area.toLowerCase() : undefined,
        englishMenu: args.english_menu || undefined,
        foreignCard: args.foreign_card || undefined,
        priceMax: args.price_max ?? null,
      });
      await log("search_local_businesses", args, null, "ok");
      return text({
        results: results.slice(0, 6).map((r) => ({
          business_id: r.business.id,
          url: `${origin}/business/${r.business.id}`,
          name: r.business.name,
          category: r.business.category,
          area: r.business.area,
          short_description: r.business.shortDescription,
          price_min: r.business.attributes.priceMin,
          price_max: r.business.attributes.priceMax,
          english_menu: r.business.attributes.englishMenu,
          foreign_card: r.business.attributes.foreignCard,
          reservation_available: r.business.attributes.reservationAvailable,
          verification_status: r.business.verificationStatus,
          reasons: r.reasons,
        })),
      });
    },
  );

  server.registerTool(
    "get_business_details",
    {
      description: "Get the full public profile of one business. Free.",
      inputSchema: {
        business_id: z.string(),
        agent_identifier: agentId,
      },
    },
    async (args) => {
      const business = await getBusiness(args.business_id);
      await log("get_business_details", args, args.business_id, business ? "ok" : "not_found");
      if (!business) return text({ error: "Business not found" });
      return text({ business, url: `${origin}/business/${args.business_id}` });
    },
  );

  server.registerTool(
    "get_verified_business_data",
    {
      description:
        "Get verified attributes with provenance. PAID: costs 0.005 USDC on Solana devnet via x402 — this tool returns payment instructions; fetch the paid URL after paying.",
      inputSchema: {
        business_id: z.string(),
        agent_identifier: agentId,
      },
    },
    async (args) => {
      const business = await getBusiness(args.business_id);
      await log("get_verified_business_data", args, args.business_id, business ? "payment_required" : "not_found");
      if (!business) return text({ error: "Business not found" });
      const product = X402_PRODUCTS["verified-data"];
      return text({
        requires_payment: true,
        price: product.price,
        currency: "USDC",
        network: SOLANA_DEVNET_ID,
        pay_to: treasuryWallet(),
        protocol: "x402 v2 (exact scheme)",
        paid_url: `${origin}/api/v1/businesses/${args.business_id}/verified-data`,
        business_url: `${origin}/business/${args.business_id}`,
        instructions:
          "GET the paid_url without payment to receive HTTP 402 with payment requirements, sign the exact-scheme payload with your Solana wallet, then retry with the PAYMENT-SIGNATURE header. See https://docs.x402.org for client SDKs. On demo servers you can call buy_verified_data instead and the server pays from its demo wallet.",
        preview: {
          business_id: business.id,
          name: business.name,
          verification_status: business.verificationStatus,
        },
      });
    },
  );

  server.registerTool(
    "buy_verified_data",
    {
      description:
        "DEMO ONLY: pay $0.005 USDC (devnet) from the server's demo wallet and return verified attributes with provenance plus the explorer tx. Disabled unless the server opts in.",
      inputSchema: {
        business_id: z.string(),
        agent_identifier: agentId,
      },
    },
    async (args) => {
      const business = await getBusiness(args.business_id);
      if (!business) {
        await log("buy_verified_data", args, args.business_id, "not_found");
        return text({ error: "Business not found" });
      }
      const bought = await demoBuyVerifiedData(origin, args.business_id);
      await log("buy_verified_data", args, args.business_id, bought.status);
      return text(bought.body);
    },
  );

  server.registerTool(
    "pay_booking_deposit",
    {
      description:
        "DEMO ONLY: pay the 1 USDC (devnet) deposit for a CONFIRMED booking from the server's demo wallet; verifies on-chain and flips the booking to PAID. The merchant must confirm first — call get_booking_status to check. Disabled unless the server opts in.",
      inputSchema: {
        booking_id: z.string(),
        agent_identifier: agentId,
      },
    },
    async (args) => {
      const booking = await getBooking(args.booking_id);
      if (!booking) {
        await log("pay_booking_deposit", args, args.booking_id, "not_found");
        return text({ error: "Booking not found" });
      }
      const paid = await demoPayDeposit(origin, args.booking_id);
      await log("pay_booking_deposit", args, booking.businessId, paid.status);
      return text(paid.body);
    },
  );

  server.registerTool(
    "get_multilingual_menu",
    {
      description:
        "Get basic menu items and prices (Korean + English names). Free. The full provenance menu is a paid x402 endpoint.",
      inputSchema: {
        business_id: z.string(),
        agent_identifier: agentId,
      },
    },
    async (args) => {
      const business = await getBusiness(args.business_id);
      await log("get_multilingual_menu", args, args.business_id, business ? "ok" : "not_found");
      if (!business) return text({ error: "Business not found" });
      return text({ menu: toMultilingualMenu(business) });
    },
  );

  server.registerTool(
    "check_booking_availability",
    {
      description:
        "Check whether a business accepts reservation requests. MVP uses merchant approval (no live seat inventory). Free.",
      inputSchema: {
        business_id: z.string(),
        date: z.string(),
        time: z.string(),
        party_size: z.number().int().min(1).max(30),
        agent_identifier: agentId,
      },
    },
    async (args) => {
      const business = await getBusiness(args.business_id);
      if (!business) {
        await log("check_booking_availability", args, args.business_id, "not_found");
        return text({ available: false, reason: "Business not found." });
      }
      const out = !business.attributes.reservationAvailable
        ? {
            available: false,
            requestable: false,
            reason: `${business.name} is walk-in only.`,
          }
        : args.party_size > 20
          ? {
              available: false,
              requestable: false,
              reason: "Parties over 20 must contact the merchant directly.",
            }
          : {
              available: true,
              requestable: true,
              instant_confirmation: false,
              reason: `${business.name} accepts reservation requests; the merchant confirms each request.`,
            };
      await log("check_booking_availability", args, args.business_id, "ok");
      return text({
        ...out,
        url: `${origin}/business/${args.business_id}`,
        ...(out.requestable ? { book_url: `${origin}/booking/${args.business_id}` } : {}),
      });
    },
  );

  server.registerTool(
    "create_booking",
    {
      description:
        "Create a PENDING reservation request. The merchant confirms it in the dashboard before any payment. Free.",
      inputSchema: {
        business_id: z.string(),
        date: z.string(),
        time: z.string(),
        party_size: z.number().int().min(1).max(30),
        customer_name: z.string(),
        customer_email: z.string().nullish(),
        special_requests: z.string().nullish(),
        agent_identifier: agentId,
      },
    },
    async (args) => {
      const parsed = createBookingSchema.safeParse({
        businessId: args.business_id,
        customerName: args.customer_name,
        customerEmail: args.customer_email ?? "",
        bookingDate: args.date,
        bookingTime: args.time,
        partySize: args.party_size,
        specialRequests: args.special_requests ?? "",
      });
      if (!parsed.success) {
        await log("create_booking", args, args.business_id, "invalid");
        return text({ error: "Invalid booking input", details: parsed.error.flatten() });
      }
      try {
        const business = await getBusiness(parsed.data.businessId);
        if (!business) {
          await log("create_booking", args, args.business_id, "not_found");
          return text({ error: "Business not found" });
        }
        if (!business.attributes.reservationAvailable) {
          await log("create_booking", args, args.business_id, "walkin_only");
          return text({ error: "This business is walk-in only" });
        }
        const booking = await createBooking(parsed.data);
        await log("create_booking", args, args.business_id, "ok");
        return text({ booking, url: `${origin}/my-trips` });
      } catch (err) {
        await log("create_booking", args, args.business_id, "error");
        return text({
          error: err instanceof StoreError ? err.message : "Could not create booking",
        });
      }
    },
  );

  server.registerTool(
    "get_booking_status",
    {
      description: "Check a reservation's current status. Free.",
      inputSchema: {
        booking_id: z.string(),
        agent_identifier: agentId,
      },
    },
    async (args) => {
      const booking = await getBooking(args.booking_id);
      await log("get_booking_status", args, booking?.businessId ?? null, booking ? "ok" : "not_found");
      if (!booking) return text({ error: "Booking not found" });
      const business = await getBusiness(booking.businessId);
      return text({
        booking,
        business_name: business?.name ?? null,
        url: `${origin}/my-trips`,
        ...(booking.status === "CONFIRMED"
          ? {
              next: "Booking is confirmed — call pay_booking_deposit to pay the 1 USDC deposit (demo servers only).",
            }
          : {}),
      });
    },
  );

  return server;
}
