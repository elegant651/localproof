import { NextRequest, NextResponse } from "next/server";
import { withX402 } from "@x402/next";
import { getBusiness } from "@/lib/businesses";
import { toMultilingualMenu } from "@/lib/geo";
import { recordApiPayment } from "@/lib/agents";
import {
  SOLANA_DEVNET_ID,
  routeConfigFor,
  getX402Server,
  payerFromPaymentHeader,
  treasuryWallet,
} from "@/lib/x402";

function businessIdFrom(req: NextRequest): string {
  const parts = req.nextUrl.pathname.split("/");
  return parts[parts.indexOf("businesses") + 1] ?? "";
}

async function handler(req: NextRequest): Promise<NextResponse> {
  const id = businessIdFrom(req);
  const business = await getBusiness(id);
  if (!business) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }
  const sig = req.headers.get("payment-signature");
  await recordApiPayment({
    productCode: "multilingual-menu",
    agentIdentifier: req.headers.get("x-agent-identifier"),
    amount: 0.01,
    network: SOLANA_DEVNET_ID,
    recipientWallet: treasuryWallet(),
    payerWallet: payerFromPaymentHeader(sig),
    transactionSignature: null,
    status: "SETTLED",
  });
  return NextResponse.json({ data: toMultilingualMenu(business) });
}

export const GET = withX402(
  handler,
  routeConfigFor("/api/v1/businesses/[id]/multilingual-menu", "multilingual-menu"),
  getX402Server(),
);
