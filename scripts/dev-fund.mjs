// Devnet funding helper for the LocalProof E2E payment test.
// Throwaway keypair in /tmp only. Never mainnet, never committed.
// Usage: node scripts/dev-fund.mjs
import { existsSync, readFileSync, writeFileSync } from "fs";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddress } from "@solana/spl-token";

const KEY_PATH = "/tmp/localproof-payer.json";
const USDC_DEVNET = new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");

const connection = new Connection("https://api.devnet.solana.com", "confirmed");

let payer;
if (existsSync(KEY_PATH)) {
  payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(KEY_PATH, "utf-8"))));
  console.log("Loaded payer:", payer.publicKey.toBase58());
} else {
  payer = Keypair.generate();
  writeFileSync(KEY_PATH, JSON.stringify(Array.from(payer.secretKey)));
  console.log("Created payer:", payer.publicKey.toBase58());
}

const sol = await connection.getBalance(payer.publicKey);
console.log("SOL:", sol / LAMPORTS_PER_SOL);

if (sol < 0.05 * LAMPORTS_PER_SOL) {
  console.log("Requesting airdrop...");
  for (let i = 0; i < 3; i++) {
    try {
      const sig = await connection.requestAirdrop(payer.publicKey, LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");
      console.log("Airdrop confirmed:", sig);
      break;
    } catch (err) {
      console.log(`Airdrop attempt ${i + 1} failed:`, err.message.split("\n")[0]);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  console.log("SOL now:", (await connection.getBalance(payer.publicKey)) / LAMPORTS_PER_SOL);
}

const ata = await getAssociatedTokenAddress(USDC_DEVNET, payer.publicKey);
const bal = await connection.getTokenAccountBalance(ata).catch(() => null);
console.log("USDC ATA:", ata.toBase58());
console.log("USDC:", bal?.value?.uiAmount ?? 0);
