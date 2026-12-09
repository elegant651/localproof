import { z } from "zod";

const serverEnvSchema = z.object({
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  SOLANA_RPC_URL: z.string().url().optional(),
  SOLANA_NETWORK: z.enum(["devnet", "mainnet-beta"]).default("devnet"),
  USDC_MINT_DEVNET: z.string().optional(),
  USDC_MINT_MAINNET: z.string().optional(),
  LOCALPROOF_WALLET: z.string().optional(),
  X402_FACILITATOR_URL: z.string().url().optional(),
  DEMO_CUSTODIAL_PAY: z.string().optional(),
  DEMO_PAYER_KEY_PATH: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (!cached) {
    cached = serverEnvSchema.parse(process.env);
  }
  return cached;
}

export function getUsdcMint(): string | undefined {
  const env = getServerEnv();
  return env.SOLANA_NETWORK === "mainnet-beta"
    ? env.USDC_MINT_MAINNET
    : env.USDC_MINT_DEVNET;
}
