// Polls the throwaway payer until funded, then prints one FUNDED line.
// Usage: node scripts/dev-watch.mjs
import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddress } from "@solana/spl-token";

const PAYER = new PublicKey("AAHY9TsGYyDdpmp4yvUVXBUYMJghW8pDc29SBkcqPKVe");
const USDC_DEVNET = new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
const connection = new Connection("https://api.devnet.solana.com", "confirmed");

const deadline = Date.now() + 30 * 60_000;
for (;;) {
  try {
    const sol = (await connection.getBalance(PAYER)) / LAMPORTS_PER_SOL;
    const ata = await getAssociatedTokenAddress(USDC_DEVNET, PAYER);
    const usdc = (await connection.getTokenAccountBalance(ata).catch(() => null))?.value?.uiAmount ?? 0;
    if (sol >= 0.03 && usdc >= 5) {
      console.log(`FUNDED sol=${sol} usdc=${usdc} payer=${PAYER.toBase58()}`);
      process.exit(0);
    }
  } catch (err) {
    console.log(`WATCH_ERROR ${err.message.split("\n")[0]}`);
  }
  if (Date.now() > deadline) {
    console.log("WATCH_TIMEOUT funds did not arrive within 30 minutes");
    process.exit(0);
  }
  await new Promise((r) => setTimeout(r, 30_000));
}
