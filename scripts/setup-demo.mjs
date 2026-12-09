// One-command setup for the LocalProof hackathon demo.
// - Adds the `localproof` MCP server to your Claude Desktop config (backed up first).
// - Arms DEMO_CUSTODIAL_PAY in .env.local (restart the dev server after).
// - Checks the throwaway demo wallet balance on devnet.
// Usage: node scripts/setup-demo.mjs [--check]
// Test hooks: CLAUDE_CONFIG_PATH and LOCALPROOF_ENV_FILE env overrides.
import { existsSync, readFileSync, writeFileSync, copyFileSync, mkdirSync } from "fs";
import { execSync } from "child_process";
import { homedir } from "os";
import { join, dirname } from "path";

const CHECK = process.argv.includes("--check");

const claudeConfigPath = () => {
  if (process.env.CLAUDE_CONFIG_PATH) return process.env.CLAUDE_CONFIG_PATH;
  const home = homedir();
  if (process.platform === "darwin")
    return join(home, "Library", "Application Support", "Claude", "claude_desktop_config.json");
  if (process.platform === "win32")
    return join(
      process.env.APPDATA || join(home, "AppData", "Roaming"),
      "Claude",
      "claude_desktop_config.json",
    );
  return join(home, ".config", "Claude", "claude_desktop_config.json");
};

const ENV_PATH = process.env.LOCALPROOF_ENV_FILE || ".env.local";
const PAYER_PATH = "/tmp/localproof-payer.json";
const USDC_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
const RPC_URL = "https://api.devnet.solana.com";

// --- 0. Locate npx (Claude needs the absolute path) ---
const findNpx = () => {
  try {
    const cmd = process.platform === "win32" ? "where npx" : "command -v npx";
    const out = execSync(cmd, { encoding: "utf-8" }).split("\n")[0].trim();
    if (out && existsSync(out)) return out;
  } catch {
    /* fall through to guesses */
  }
  const guesses =
    process.platform === "win32"
      ? []
      : [
          "/usr/local/bin/npx",
          "/opt/homebrew/bin/npx",
          "/opt/local/bin/npx",
          join(homedir(), ".nvm", "versions", "default", "bin", "npx"),
        ];
  return guesses.find((g) => existsSync(g)) ?? null;
};

const npx = findNpx();
if (!npx) {
  console.error("❌ npx not found. Install Node.js 20+ first, then re-run.");
  process.exit(1);
}
console.log(`✓ npx: ${npx}`);

// --- 1. Claude Desktop config (merge, never clobber) ---
const cfgPath = claudeConfigPath();
let cfg = {};
const cfgExists = existsSync(cfgPath);
if (cfgExists) {
  try {
    cfg = JSON.parse(readFileSync(cfgPath, "utf-8"));
  } catch {
    console.error(`❌ ${cfgPath} is not valid JSON. Fix it by hand, then re-run.`);
    process.exit(1);
  }
  if (typeof cfg !== "object" || cfg === null || Array.isArray(cfg)) {
    console.error(`❌ ${cfgPath} is not a JSON object. Fix it by hand, then re-run.`);
    process.exit(1);
  }
}
const entry = { command: npx, args: ["-y", "mcp-remote", "http://localhost:3000/api/mcp"] };
const current = cfg.mcpServers?.localproof;
if (JSON.stringify(current) === JSON.stringify(entry)) {
  console.log("✓ Claude Desktop config already has the localproof server.");
} else {
  cfg.mcpServers = { ...(cfg.mcpServers || {}), localproof: entry };
  if (CHECK) {
    console.log(`[check] would write localproof server to ${cfgPath}`);
  } else {
    mkdirSync(dirname(cfgPath), { recursive: true });
    if (cfgExists) {
      copyFileSync(cfgPath, `${cfgPath}.backup-${Date.now()}`);
      console.log("✓ Claude Desktop config updated (original backed up).");
    } else {
      console.log("✓ Claude Desktop config created.");
    }
  }
}

// --- 2. Arm the demo buy flag in .env.local ---
const armEnv = () => {
  if (!existsSync(ENV_PATH))
    return { text: "# LocalProof demo\nDEMO_CUSTODIAL_PAY=true\n", changed: true };
  const lines = readFileSync(ENV_PATH, "utf-8").split("\n");
  let found = false;
  const next = lines.map((l) => {
    if (/^\s*DEMO_CUSTODIAL_PAY\s*=/.test(l)) {
      found = true;
      return "DEMO_CUSTODIAL_PAY=true";
    }
    return l;
  });
  if (!found) {
    if (next.length > 0 && next[next.length - 1].trim() !== "") next.push("");
    next.push("DEMO_CUSTODIAL_PAY=true");
  }
  let text = next.join("\n");
  if (!text.endsWith("\n")) text += "\n";
  return { text, changed: text !== readFileSync(ENV_PATH, "utf-8") };
};

const envOut = armEnv();
if (!envOut.changed) {
  console.log("✓ DEMO_CUSTODIAL_PAY already armed.");
} else if (CHECK) {
  console.log(`[check] would arm DEMO_CUSTODIAL_PAY in ${ENV_PATH}`);
} else {
  writeFileSync(ENV_PATH, envOut.text);
  console.log(`✓ DEMO_CUSTODIAL_PAY=true in ${ENV_PATH}`);
}

// --- 3. Demo wallet balance (read-only) ---
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const toBase58 = (bytes) => {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) + BigInt(b);
  let s = "";
  while (n > 0n) {
    const mod = n % 58n;
    n = n / 58n;
    s = B58[Number(mod)] + s;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    s = `1${s}`;
  }
  return s || "1";
};

const rpc = async (method, params) => {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(15000),
  });
  const j = await res.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
};

if (!existsSync(PAYER_PATH)) {
  console.log("! Demo wallet missing. Create + fund it: node scripts/dev-fund.mjs");
} else {
  try {
    const secret = Uint8Array.from(JSON.parse(readFileSync(PAYER_PATH, "utf-8")));
    const pubkey = toBase58(secret.slice(32));
    const bal = await rpc("getBalance", [pubkey]);
    const lamports = typeof bal?.value === "number" ? bal.value : 0;
    const accts = await rpc("getTokenAccountsByOwner", [pubkey, { mint: USDC_MINT }, { encoding: "jsonParsed" }]);
    const usdc = accts.value?.[0]?.account?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0;
    console.log(`✓ Demo wallet ${pubkey}: ${(lamports / 1e9).toFixed(3)} SOL, ${usdc} USDC`);
    if (lamports === 0 || usdc === 0) {
      console.log("  Fund it: https://faucet.solana.com (SOL) + https://faucet.circle.com (devnet USDC).");
    }
  } catch (err) {
    console.log(`! Wallet check failed (${String(err).slice(0, 120)}). Verify funds by hand.`);
  }
}

console.log(`
Next steps:
1. Restart your dev server (picks up .env.local).
2. Fully quit + reopen Claude Desktop (first launch downloads mcp-remote, ~1 min).
3. Prompt: Find a seafood restaurant near Gwangalli with an English menu and
   foreign card support. Check availability for 2 people the day after
   tomorrow at 18:00, request the booking, then buy its verified data
   and show me the payment explorer link. Include links to the business
   and booking pages.
   After you Confirm the booking in the merchant dashboard, prompt:
   The merchant confirmed the booking. Pay the 1 USDC deposit for it
   and show me the explorer link.
`);
