// Live MCP gateway test: list tools, then drive search -> details ->
// availability -> booking -> status -> cancel.
// Usage: BASE=http://localhost:3105 node scripts/dev-mcp-test.mjs
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE = process.env.BASE ?? "http://localhost:3105";
const client = new Client({ name: "localproof-test", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/api/mcp`)));

const tools = await client.listTools();
console.log("tools:", tools.tools.map((t) => t.name).join(", "));
if (tools.tools.length < 7) throw new Error("expected 7+ tools");

const call = async (name, args) => {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content?.[0]?.text ?? "";
  return JSON.parse(text);
};

const search = await call("search_local_businesses", {
  query: "seafood",
  area: "gwangalli",
  english_menu: true,
  foreign_card: true,
  agent_identifier: "dev-mcp-test",
});
console.log("search results:", search.results.length, "| top:", search.results[0]?.name);
const bizId = search.results[0].business_id;

const details = await call("get_business_details", { business_id: bizId });
console.log("details:", details.business.name, "| menus:", details.business.menus.length);

const paid = await call("get_verified_business_data", { business_id: bizId });
console.log("verified-data requires_payment:", paid.requires_payment, "| price:", paid.price);

const date = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
const avail = await call("check_booking_availability", {
  business_id: bizId,
  date,
  time: "18:00",
  party_size: 2,
});
console.log("availability:", avail.available, "|", avail.reason);

const created = await call("create_booking", {
  business_id: bizId,
  date,
  time: "18:00",
  party_size: 2,
  customer_name: "MCP Tester",
});
console.log("booking:", created.booking.id, created.booking.status);

const status = await call("get_booking_status", { booking_id: created.booking.id });
console.log("status:", status.booking.status, "| biz:", status.business_name);

// Tidy up via the v1 REST API (also proves REST+MCP interop).
const cancelRes = await fetch(`${BASE}/api/v1/bookings/${created.booking.id}/cancel`, { method: "POST" });
console.log("cancel ->", cancelRes.status);
if (!cancelRes.ok) throw new Error("cancel failed");

await client.close();
console.log("MCP_OK");
