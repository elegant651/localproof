import "server-only";
import { getServerEnv } from "@/lib/env";
import type { Business } from "@/lib/types";

/** v2 §4.3 verified-data shape: values bundled with provenance. */
export function toVerifiedData(business: Business) {
  const a = business.attributes;
  const attr = (value: unknown, field: string) => {
    const src = business.sources.find((s) => s.fieldName === field);
    return {
      value,
      status: src ? src.verificationStatus.toLowerCase() : "unverified",
      source_type: src?.sourceType ?? null,
      verified_at: src?.verifiedAt ?? null,
    };
  };
  return {
    business_id: business.id,
    name: business.name,
    name_ko: business.nameKo,
    category: business.category,
    location: { city: "Busan", district: business.area },
    attributes: {
      english_menu: attr(a.englishMenu, "english_menu"),
      foreign_card: attr(a.foreignCard, "foreign_card"),
      tax_refund: attr(a.taxRefund, "tax_refund"),
      supported_languages: attr(a.supportedLanguages, "supported_languages"),
      reservation_available: attr(a.reservationAvailable, "reservation_available"),
      price_min: attr(a.priceMin, "price_min"),
      price_max: attr(a.priceMax, "price_max"),
      business_hours: attr(a.businessHours, "business_hours"),
      closed_days: attr(a.closedDays, "closed_days"),
    },
    verification_status: business.verificationStatus,
    last_verified_at: business.lastVerifiedAt,
    sources: business.sources,
  };
}

export function toMultilingualMenu(business: Business) {
  return {
    business_id: business.id,
    name: business.name,
    currency: "KRW",
    items: business.menus.map((m) => ({
      name_ko: m.name,
      name_en: m.nameEn,
      price: m.price,
      currency: m.currency,
    })),
    languages: business.attributes.supportedLanguages,
    english_menu_available: business.attributes.englishMenu,
    last_verified_at: business.lastVerifiedAt,
    provenance: "LocalProof merchant data; unverified fields are null, never guessed.",
  };
}

const DESCRIPTION_PROMPT = `Write a 2-3 sentence AI-search-friendly business description for a travel directory, using ONLY the facts below. Never invent details. Reply in the requested language, plain text, no quotes.`;

export async function generateDescription(
  business: Business,
  language: string,
): Promise<{ text: string; provider: "openai" | "local" }> {
  const a = business.attributes;
  const facts = [
    `Name: ${business.name}`,
    `Category: ${business.category}, ${business.area}, Busan`,
    `Summary: ${business.shortDescription}`,
    `Price: ${a.priceMin ?? "?"}-${a.priceMax ?? "?"} KRW`,
    `English menu: ${a.englishMenu ?? "unknown"}`,
    `International cards: ${a.foreignCard ?? "unknown"}`,
    `Hours: ${a.businessHours ?? "unknown"}`,
  ].join("\n");
  const env = getServerEnv();
  if (env.OPENAI_API_KEY) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.3,
          max_tokens: 200,
          messages: [
            { role: "system", content: DESCRIPTION_PROMPT },
            {
              role: "user",
              content: `Language: ${language}\nFacts:\n${facts}`,
            },
          ],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text: string | undefined =
          data.choices?.[0]?.message?.content?.trim();
        if (text) return { text, provider: "openai" };
      }
    } catch (err) {
      console.error("description generation failed, using template:", err);
    }
  }
  const bits = [
    `${business.name} is a ${business.category} spot in ${business.area}, Busan.`,
    business.shortDescription,
  ];
  if (a.englishMenu === true) bits.push("English menu available.");
  if (a.foreignCard === true) bits.push("International cards accepted.");
  return { text: bits.join(" "), provider: "local" };
}
