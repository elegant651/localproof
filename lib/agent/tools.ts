import "server-only";
import {
  getBusiness,
  listBusinesses,
  searchBusinesses,
  type SearchIntent,
} from "@/lib/businesses";

/** Detect response language from query text. Defaults to English. */
export function detectLanguage(text: string): string {
  if (/[\u3040-\u309f\u30a0-\u30ff]/.test(text)) return "ja";
  if (/[\uac00-\ud7af]/.test(text)) return "ko";
  if (/[\u4e00-\u9fff]/.test(text)) return "zh";
  return "en";
}

const CATEGORY_KEYWORDS: [RegExp, string][] = [
  [/sashimi|hoe\b|raw fish|sushi|seafood|fish|clam|oyster|mackerel|grill.*fish|haemul|jagalchi.*food/i, "seafood"],
  [/hanwoo|galbi|samgyeopsal|k-?bbq|\bbbq\b|barbecue|grill.*meat|meat/i, "bbq"],
  [/bibimbap|gukbap|kalguksu|kimchi|bulgogi|tteokbokki|korean( food| restaurant)?|eomuk|hotpot|shabu|dumpling|noodle/i, "korean"],
  [/caf[eé]|coffee|latte|brunch|dessert|bingsu|tea/i, "cafe"],
  [/bar\b|beer|pub|cocktail|soju|pocha|wine|nightlife|drink/i, "bar"],
  [/street.?food|hotteok|stall|snack|tteokgalbi|yakgwa/i, "street-food"],
  [/market|gukje|jagalchi(?!.*grill)/i, "market"],
  [/shop|shopping|souvenir|mall|fashion|cosmetic|gift/i, "shopping"],
  [/tower|observatory|bridge|cruise|capsule|blue line|sight|view|attraction|landmark/i, "attraction"],
  [/surf|paddle|sup\b|tour|spa|jjimjil|yacht|activity|experience|lesson|rental/i, "activity"],
];

const AREA_KEYWORDS: [RegExp, string][] = [
  [/gwangalli|gwangan|millak|suyeong/i, "gwangalli"],
  [/nampo|jagalchi|biff|gukje|yongdu|gamcheon|jung-?gu/i, "nampo"],
  [/haeundae|mipo|dalmaji|songjeong|marine city|centum/i, "haeundae"],
];

export interface LocalIntent extends SearchIntent {
  businessNameQuery: string | null;
  wantsBooking: boolean;
  partySize: number | null;
}

export function extractIntent(message: string): LocalIntent {
  let category: string | undefined;
  for (const [re, cat] of CATEGORY_KEYWORDS) {
    if (re.test(message)) {
      category = cat;
      break;
    }
  }
  let area: string | undefined;
  for (const [re, a] of AREA_KEYWORDS) {
    if (re.test(message)) {
      area = a;
      break;
    }
  }
  const englishMenu = /english menu|english-?menu|menu in english/i.test(message)
    ? true
    : undefined;
  const foreignCard = /international card|foreign card|credit card|card payment|pay.*card|visa|mastercard/i.test(
    message,
  )
    ? true
    : undefined;
  const priceMax = /cheap|affordable|budget|inexpensive|low-cost/i.test(message)
    ? 15000
    : null;
  const wantsBooking = /book|reserve|table|seat|tonight|tomorrow/i.test(message);
  const partyMatch = message.match(
    /(\d+)\s*(people|persons|guests|pax)|for\s+(\d+)|party of (\d+)/i,
  );
  const partySize = partyMatch
    ? Number(partyMatch[1] ?? partyMatch[3] ?? partyMatch[4])
    : null;
  // "Tell me about X" → business name lookup
  let businessNameQuery: string | null = null;
  const aboutMatch = message.match(
    /(?:tell me about|about|info(?:rmation)? on|details (?:of|for))\s+(.+?)(?:\?|$)/i,
  );
  if (aboutMatch) {
    businessNameQuery = aboutMatch[1].trim().replace(/\s+/g, " ");
  }
  // Strip obvious non-name queries
  if (
    businessNameQuery &&
    /^(it|this|that|them|more|options|places?)$/i.test(businessNameQuery)
  ) {
    businessNameQuery = null;
  }
  return {
    category,
    area,
    englishMenu,
    foreignCard,
    priceMax,
    query: message,
    language: detectLanguage(message),
    businessNameQuery,
    wantsBooking,
    partySize,
  };
}

export async function findBusinessByName(
  nameQuery: string,
  language: string,
) {
  const all = await listBusinesses({ language });
  const q = nameQuery.toLowerCase();
  const words = q.split(/\s+/).filter((w) => w.length > 2);
  let best: (typeof all)[number] | null = null;
  let bestScore = 0;
  for (const b of all) {
    const hay = `${b.name} ${b.nameKo ?? ""}`.toLowerCase();
    if (hay.includes(q) && q.length > 3) return b;
    let score = 0;
    for (const w of words) if (hay.includes(w)) score++;
    if (score > bestScore && score >= Math.min(2, words.length)) {
      bestScore = score;
      best = b;
    }
  }
  return best;
}

// ---------- Agent tools (used by both OpenAI function-calling and local pipeline) ----------

export const toolDefinitions = [
  {
    type: "function",
    function: {
      name: "search_local_businesses",
      description:
        "Search verified Busan businesses by category, area, and traveler requirements.",
      parameters: {
        type: "object",
        properties: {
          category: {
            type: "string",
            description:
              "One of: seafood, korean, bbq, cafe, bar, street-food, market, shopping, attraction, activity",
          },
          area: {
            type: "string",
            description: "One of: gwangalli, nampo, haeundae",
          },
          english_menu: {
            type: "boolean",
            description: "Require an English menu",
          },
          foreign_card: {
            type: "boolean",
            description: "Require international card acceptance",
          },
          price_max: {
            type: "number",
            description: "Max starting price in KRW",
          },
          query: { type: "string", description: "Free-text keywords" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_business_details",
      description: "Get full details for one business by ID.",
      parameters: {
        type: "object",
        properties: { business_id: { type: "string" } },
        required: ["business_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "verify_business_information",
      description:
        "Check verification sources and status for specific fields of a business.",
      parameters: {
        type: "object",
        properties: {
          business_id: { type: "string" },
          fields: { type: "array", items: { type: "string" } },
        },
        required: ["business_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "check_booking_availability",
      description:
        "Check whether a business accepts reservations and if a party size is allowed.",
      parameters: {
        type: "object",
        properties: {
          business_id: { type: "string" },
          date: { type: "string", description: "YYYY-MM-DD" },
          time: { type: "string", description: "HH:MM" },
          party_size: { type: "number" },
        },
        required: ["business_id", "date", "time", "party_size"],
      },
    },
  },
] as const;

type ToolName =
  | "search_local_businesses"
  | "get_business_details"
  | "verify_business_information"
  | "check_booking_availability";

export async function executeTool(
  name: ToolName,
  args: Record<string, unknown>,
  language: string,
): Promise<unknown> {
  switch (name) {
    case "search_local_businesses": {
      const results = await searchBusinesses({
        category:
          typeof args.category === "string" ? args.category : undefined,
        area: typeof args.area === "string" ? args.area : undefined,
        englishMenu: args.english_menu === true || undefined,
        foreignCard: args.foreign_card === true || undefined,
        priceMax:
          typeof args.price_max === "number" ? args.price_max : null,
        query: typeof args.query === "string" ? args.query : undefined,
        language,
      });
      return results.slice(0, 6).map((r) => ({
        id: r.business.id,
        name: r.business.name,
        category: r.business.category,
        area: r.business.area,
        short_description: r.business.shortDescription,
        price_min: r.business.attributes.priceMin,
        price_max: r.business.attributes.priceMax,
        english_menu: r.business.attributes.englishMenu,
        foreign_card: r.business.attributes.foreignCard,
        supported_languages: r.business.attributes.supportedLanguages,
        reservation_available: r.business.attributes.reservationAvailable,
        business_hours: r.business.attributes.businessHours,
        verification_status: r.business.verificationStatus,
        reasons: r.reasons,
      }));
    }
    case "get_business_details": {
      const b = await getBusiness(String(args.business_id), language);
      return b ?? { error: "Business not found" };
    }
    case "verify_business_information": {
      const b = await getBusiness(String(args.business_id), language);
      if (!b) return { error: "Business not found" };
      const fields = Array.isArray(args.fields)
        ? (args.fields as string[])
        : null;
      const sources = fields
        ? b.sources.filter((s) => fields.includes(s.fieldName))
        : b.sources;
      return {
        business_id: b.id,
        verification_status: b.verificationStatus,
        last_verified_at: b.lastVerifiedAt,
        sources,
      };
    }
    case "check_booking_availability": {
      const b = await getBusiness(String(args.business_id), language);
      if (!b) return { available: false, reason: "Business not found." };
      if (!b.attributes.reservationAvailable) {
        return {
          available: false,
          reason: `${b.name} is walk-in only and does not take reservations.`,
        };
      }
      const party =
        typeof args.party_size === "number" ? args.party_size : 2;
      if (party > 20) {
        return {
          available: false,
          reason: `Parties over 20 should contact ${b.name} directly.`,
        };
      }
      return {
        available: true,
        reason: `${b.name} accepts reservations. Proceed to the booking page to request ${args.date} at ${args.time} for ${party}.`,
      };
    }
  }
}
