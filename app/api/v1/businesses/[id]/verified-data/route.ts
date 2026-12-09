import { NextRequest, NextResponse } from "next/server";
import { withX402 } from "@x402/next";
import { getBusiness } from "@/lib/businesses";
import { toVerifiedData } from "@/lib/geo";
import { getExternalVerification } from "@/lib/redtable";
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
  // Signature was verified by the facilitator before reaching here;
  // settlement completes right after this successful response.
  const sig = req.headers.get("payment-signature");
  await recordApiPayment({
    productCode: "verified-data",
    agentIdentifier: req.headers.get("x-agent-identifier"),
    amount: 0.005,
    network: SOLANA_DEVNET_ID,
    recipientWallet: treasuryWallet(),
    payerWallet: payerFromPaymentHeader(sig),
    transactionSignature: null,
    status: "SETTLED",
  });
  const externalVerification = await getExternalVerification(business);
  return NextResponse.json({
    data: { ...toVerifiedData(business), external_verification: externalVerification },
  });
}

export const GET = withX402(
  handler,
  routeConfigFor("/api/v1/businesses/[id]/verified-data", "verified-data"),
  getX402Server(),
);
