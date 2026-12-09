// Real agentic demo: an LLM buyer uses the MCP gateway and pays x402 by itself.
// Goal-driven loop — no scripted steps. The agent decides which tools to call,
// sees the 402, signs the exact payment with its own wallet, and continues.
//
// Needs: OPENAI_API_KEY in .env.local, funded /tmp/localproof-payer.json.
// Usage: BASE=http://localhost:3106 node scripts/dev-agent-demo.mjs "your goal"
import { readFileSync } from "fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { x402Client } from "@x402/core/client";
import { x402HTTPClient } from "@x402/core/http";
import { registerExactSvmScheme } from "@x402/svm/exact/client";
import { createKeyPairSignerFromBytes } from "@solana/kit";

const BASE = process.env.BASE ?? "http://localhost:3106";
const GOAL =
  process.argv.slice(2).join(" ") ||
  "Find a seafood restaurant near Gwangalli with an English menu and foreign card support for 2 people, buy its verified data, and request a booking for the day after tomorrow at 18:00.";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf-8")
    .split("\n")
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).trim()];
    }),
);
if (!env.OPENAI_API_KEY) throw new Error("Set OPENAI_API_KEY in .env.local");

// --- Agent wallet (x402 buyer) ---
const secret = Uint8Array.from(JSON.parse(readFileSync("/tmp/localproof-payer.json", "utf-8")));
const signer = await createKeyPairSignerFromBytes(secret);
const core = new x402Client();
registerExactSvmScheme(core, { signer });
const x402 = new x402HTTPClient(core);
let spend = 0;

// --- MCP connection ---
const mcp = new Client({ name: "localproof-buyer", version: "1.0.0" });
await mcp.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/api/mcp`)));
const clean = (args) =>
  Object.fromEntries(
    Object.entries(args).filter(([, v]) => v !== null && v !== undefined && v !== ""),
  );
const mcpCall = async (name, args) => {
  try {
    const res = await mcp.callTool({ name, arguments: { ...clean(args), agent_identifier: "buyer-agent" } });
    const text = res.content?.[0]?.text ?? "{}";
    try {
      return JSON.parse(text);
    } catch {
      return { raw: text.slice(0, 1000) };
    }
  } catch (err) {
    return { error: String(err?.message ?? err).slice(0, 500) };
  }
};

// --- x402 auto-pay fetch ---
const buyUrl = async (path, method = "GET", body) => {
  const first = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (first.status !== 402) {
    return { status: first.status, body: await first.text().then((t) => t.slice(0, 500)) };
  }
  const reqs = x402.getPaymentRequiredResponse(
    (n) => first.headers.get(n),
    await first.json(),
  );
  const accept = reqs.accepts?.[0];
  console.log(`  💳 402: price unknown-scheme=${accept?.scheme} network=${accept?.network} — signing…`);
  const payload = await x402.createPaymentPayload(reqs);
  const paid = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...x402.encodePaymentSignatureHeader(payload),
      "x-agent-identifier": "buyer-agent",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await paid.json();
  const settle = x402.getPaymentSettleResponse((n) => paid.headers.get(n));
  const tx = settle?.transaction;
  console.log(`  ✅ settled: ${tx ?? "(no settlement header)"}`);
  if (tx) console.log(`  🔗 EXPLORER https://explorer.solana.com/tx/${tx}?cluster=devnet`);
  return { status: paid.status, data, tx };
};

// --- LLM tool definitions ---
const TOOLS = [
  { name: "mcp_search", description: "Search verified Busan businesses (free). Args: query, category, area, english_menu, foreign_card, price_max.", params: ["query", "category", "area", "english_menu", "foreign_card", "price_max"] },
  { name: "mcp_details", description: "Get a business profile (free). Args: business_id.", params: ["business_id"] },
  { name: "mcp_availability", description: "Check reservation requestability (free). Args: business_id, date, time, party_size.", params: ["business_id", "date", "time", "party_size"] },
  { name: "mcp_create_booking", description: "Create a PENDING booking (free). Args: business_id, date, time, party_size, customer_name.", params: ["business_id", "date", "time", "party_size", "customer_name"] },
  { name: "mcp_booking_status", description: "Check booking status (free). Args: booking_id.", params: ["booking_id"] },
  { name: "buy_verified_data", description: "Buy verified attributes with provenance. COSTS $0.005 USDC on Solana devnet, auto-paid from the agent wallet. Args: business_id.", params: ["business_id"] },
];

const toOpenAITool = (t) => ({
  type: "function",
  function: {
    name: t.name,
    description: t.description,
    parameters: {
      type: "object",
      properties: Object.fromEntries(t.params.map((p) => [p, {}])),
      required: t.params.filter((p) => !["query", "category", "area"].includes(p)),
    },
  },
});

const PRICES = { buy_verified_data: 0.005 };

const runTool = async (name, args) => {
  console.log(`  🔧 ${name}(${JSON.stringify(args).slice(0, 120)})`);
  switch (name) {
    case "mcp_search":
      return mcpCall("search_local_businesses", args);
    case "mcp_details":
      return mcpCall("get_business_details", args);
    case "mcp_availability":
      return mcpCall("check_booking_availability", args);
    case "mcp_create_booking":
      return mcpCall("create_booking", args);
    case "mcp_booking_status":
      return mcpCall("get_booking_status", args);
    case "buy_verified_data": {
      const r = await buyUrl(`/api/v1/businesses/${args.business_id}/verified-data`);
      spend += PRICES.buy_verified_data;
      return r;
    }
    default:
      return { error: `unknown tool ${name}` };
  }
};

const chat = async (messages) => {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.2,
      messages,
      tools: TOOLS.map(toOpenAITool),
      tool_choice: "auto",
    }),
  });
  if (!res.ok) throw new Error(`LLM ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).choices[0].message;
};

console.log(`🎯 GOAL: ${GOAL}\n`);
const today = new Date().toISOString().slice(0, 10);
const messages = [
  {
    role: "system",
    content: `You are a travel buyer agent. Today is ${today}. Achieve the user's goal using the tools. Rules: verify business facts with buy_verified_data before recommending (it costs $0.005 — worth it); never invent prices, hours, or availability; report total spend at the end; keep the final summary under 120 words with business name, booking id/status, and what you paid for.`,
  },
  { role: "user", content: GOAL },
];

for (let step = 0; step < 12; step++) {
  const msg = await chat(messages);
  messages.push(msg);
  const calls = msg.tool_calls ?? [];
  if (calls.length === 0) {
    console.log(`\n🤖 AGENT:\n${msg.content}\n\n💰 Total x402 spend: $${spend.toFixed(3)} USDC`);
    break;
  }
  for (const call of calls) {
    const args = JSON.parse(call.function.arguments || "{}");
    const result = await runTool(call.function.name, args);
    messages.push({
      role: "tool",
      tool_call_id: call.id,
      content: JSON.stringify(result).slice(0, 4000),
    });
  }
  if (step === 11) console.log("\n⚠️ step budget exhausted");
}
await mcp.close();
console.log("AGENT_DONE");
