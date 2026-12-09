import "server-only";
import { isSupabaseConfigured, supaInsert } from "@/lib/supabase";

/** Best-effort audit log for MCP tool calls. Never throws. */
export async function logAgentRequest(opts: {
  agentIdentifier: string | null;
  businessId?: string | null;
  toolName: string;
  requestPayload: unknown;
  responseStatus: string;
}): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    await supaInsert("agent_requests", {
      agent_identifier: opts.agentIdentifier,
      business_id: opts.businessId ?? null,
      tool_name: opts.toolName,
      request_payload: opts.requestPayload as Record<string, unknown>,
      response_status: opts.responseStatus,
    });
  } catch (err) {
    console.error("agent_requests log failed:", err);
  }
}

/** Record an x402 API_ACCESS payment. Unique tx prevents double-processing. */
export async function recordApiPayment(opts: {
  productCode: string;
  agentIdentifier: string | null;
  amount: number;
  network: string;
  recipientWallet: string;
  payerWallet: string | null;
  transactionSignature: string | null;
  status: string;
}): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    await supaInsert("api_payments", {
      product_code: opts.productCode,
      agent_identifier: opts.agentIdentifier,
      amount: opts.amount,
      currency: "USDC",
      network: opts.network,
      recipient_wallet: opts.recipientWallet,
      payer_wallet: opts.payerWallet,
      transaction_signature: opts.transactionSignature,
      status: opts.status,
    });
  } catch (err) {
    console.error("api_payments log failed:", err);
  }
}
