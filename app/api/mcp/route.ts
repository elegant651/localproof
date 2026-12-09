import { NextResponse } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { buildMcpServer } from "@/lib/mcp/server";

/** LocalProof MCP gateway (stateless Streamable HTTP). */
export async function POST(request: Request) {
  const server = buildMcpServer(new URL(request.url).origin);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  await server.connect(transport);
  return transport.handleRequest(request);
}

export async function GET() {
  return NextResponse.json(
    {
      error:
        "Stateless MCP endpoint: use POST with JSON-RPC (initialize, tools/list, tools/call).",
    },
    { status: 405 },
  );
}

export async function DELETE() {
  return NextResponse.json({ error: "No sessions in stateless mode." }, { status: 405 });
}
