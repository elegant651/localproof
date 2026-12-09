import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { getServerEnv } from "@/lib/env";
import { searchBusinesses } from "@/lib/businesses";
import { logRecommendationEvents } from "@/lib/store";
import {
  detectLanguage,
  executeTool,
  extractIntent,
  findBusinessByName,
  toolDefinitions,
} from "@/lib/agent/tools";

const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(2000),
      }),
    )
    .min(1)
    .max(20),
  sessionId: z.string().optional(),
});

const SYSTEM_PROMPT = `You are LocalProof, an AI travel assistant for international visitors in Busan, South Korea.
Rules:
- Answer ONLY from the tool results (verified business database). Never invent businesses, prices, hours, or availability.
- If a field is null or unknown, say "Unknown" — never guess.
- Recommend at most 3 places per reply, with one reason each tied to tool data.
- When the user wants to book, confirm availability with check_booking_availability, then tell them to use the booking page link (/booking/<business_id>).
- Never execute or promise payments yourself; payments happen on the payment page after booking confirmation.
- Reply in the user's language (English default).`;

interface OpenAIMessage {
  role: string;
  content: string | null;
  tool_calls?: {
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }[];
  tool_call_id?: string;
  name?: string;
}

async function runOpenAIChat(
  apiKey: string,
  userMessages: { role: string; content: string }[],
  language: string,
): Promise<{ reply: string; businessIds: string[] }> {
  const messages: OpenAIMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...userMessages,
  ];
  const businessIds: string[] = [];
  let reply = "";
  for (let step = 0; step < 6; step++) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages,
        tools: toolDefinitions,
        tool_choice: "auto",
        temperature: 0.3,
        max_tokens: 800,
      }),
    });
    if (!res.ok) throw new Error(`OpenAI error: ${res.status}`);
    const data = await res.json();
    const choice = data.choices?.[0]?.message as OpenAIMessage | undefined;
    if (!choice) throw new Error("Empty OpenAI response");
    messages.push(choice);
    const calls = choice.tool_calls ?? [];
    if (calls.length === 0) {
      reply = choice.content ?? "";
      break;
    }
    for (const call of calls) {
      let result: unknown;
      try {
        const args = JSON.parse(call.function.arguments || "{}") as Record<
          string,
          unknown
        >;
        result = await executeTool(
          call.function.name as Parameters<typeof executeTool>[0],
          args,
          language,
        );
        if (
          call.function.name === "search_local_businesses" &&
          Array.isArray(result)
        ) {
          for (const r of result as { id?: string }[]) {
            if (r.id && !businessIds.includes(r.id)) businessIds.push(r.id);
          }
        }
        if (call.function.name === "get_business_details") {
          const id = (result as { id?: string })?.id;
          if (id && !businessIds.includes(id)) businessIds.push(id);
        }
      } catch (err) {
        result = { error: err instanceof Error ? err.message : "tool failed" };
      }
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result).slice(0, 6000),
      });
    }
  }
  return { reply: reply || "I could not find matching places.", businessIds };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { messages } = parsed.data;
  const sessionId = parsed.data.sessionId ?? randomUUID();
  const lastUser = [...messages].reverse().find((m) => m.role === "user")!;
  const language = detectLanguage(lastUser.content);

  const env = getServerEnv();
  let reply: string;
  let businessIds: string[] = [];
  let provider: "openai" | "local" = "local";

  if (env.OPENAI_API_KEY) {
    try {
      const out = await runOpenAIChat(
        env.OPENAI_API_KEY,
        messages.map((m) => ({ role: m.role, content: m.content })),
        language,
      );
      reply = out.reply;
      businessIds = out.businessIds.slice(0, 3);
      provider = "openai";
    } catch (err) {
      console.error("OpenAI chat failed, using local pipeline:", err);
      reply = "";
    }
  } else {
    reply = "";
  }

  if (!reply) {
    // Local pipeline: keyword intent → verified DB search → composed answer.
    const intent = extractIntent(lastUser.content);
    intent.language = language;
    if (intent.businessNameQuery) {
      const match = await findBusinessByName(
        intent.businessNameQuery,
        language,
      );
      if (match) {
        businessIds = [match.id];
        const a = match.attributes;
        const facts = [
          `Category: ${match.category}, ${match.area}`,
          `Price: ${a.priceMin != null || a.priceMax != null ? `${a.priceMin ?? "?"}–${a.priceMax ?? "?"} KRW` : "Unknown"}`,
          `English menu: ${a.englishMenu === null ? "Unknown" : a.englishMenu ? "Yes" : "No"}`,
          `International cards: ${a.foreignCard === null ? "Unknown" : a.foreignCard ? "Yes" : "No"}`,
          `Hours: ${a.businessHours ?? "Unknown"}`,
          `Reservations: ${a.reservationAvailable ? "Available — use the booking link below." : "Walk-in only."}`,
          `Status: ${match.verificationStatus}${match.lastVerifiedAt ? ` (verified ${match.lastVerifiedAt.slice(0, 10)})` : ""}`,
        ];
        reply = `${match.name} — ${match.shortDescription}\n\n${facts.map((f) => `• ${f}`).join("\n")}`;
      } else {
        reply = `I couldn't find a place called "${intent.businessNameQuery}" in verified Busan data. Try one of these instead:`;
        const fallback = await searchBusinesses({
          query: intent.businessNameQuery,
          language,
        });
        businessIds = fallback.slice(0, 3).map((r) => r.business.id);
      }
    } else {
      const results = await searchBusinesses(intent);
      const top = results.slice(0, 3);
      businessIds = top.map((r) => r.business.id);
      if (top.length === 0) {
        reply =
          "No verified places match all of those requirements. Try removing one (for example, the card or English-menu filter) and ask again.";
      } else {
        const lines = top.map((r, i) => {
          const b = r.business;
          const reason =
            r.reasons.length > 0
              ? ` ${r.reasons.join(" ")}`
              : "";
          return `${i + 1}. **${b.name}** (${b.category}, ${b.area}) — ${b.shortDescription}${reason}`;
        });
        reply = `Here are ${top.length} verified option${top.length === 1 ? "" : "s"}:\n\n${lines.join("\n\n")}`;
        if (intent.wantsBooking) {
          const reservable = top.find(
            (r) => r.business.attributes.reservationAvailable,
          );
          if (reservable) {
            reply += `\n\nTo book${intent.partySize ? ` for ${intent.partySize}` : ""}, open ${reservable.business.name} below and choose “Make reservation”.`;
          } else {
            reply += `\n\nThese picks are walk-in only — ask me for a reservable alternative if you want to book ahead.`;
          }
        }
      }
    }
  }

  // Fetch full business cards for the reply.
  const { getBusiness } = await import("@/lib/businesses");
  const businesses = (
    await Promise.all(businessIds.map((id) => getBusiness(id, language)))
  ).filter((b): b is NonNullable<typeof b> => b !== null);
  businessIds = businesses.map((b) => b.id);

  // Recommendation analytics (future GEO). Fire-and-forget.
  const lastQuery = lastUser.content.slice(0, 80);
  void logRecommendationEvents(
    businessIds.map((id, i) => ({
      sessionId,
      businessId: id,
      recommendationRank: i + 1,
      queryCategory: extractIntent(lastQuery).category ?? null,
      language,
      bookingId: null,
    })),
  ).catch((err) => console.error("recommendation log failed:", err));

  return NextResponse.json({ reply, businesses, sessionId, provider });
}
