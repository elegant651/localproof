# LocalProof

AI-powered local discovery & commerce for international travelers in Busan.

**Discover → Verify → Recommend → Book → Pay**

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS v4 + shadcn/ui-compatible components
- Supabase (Postgres + Auth + Storage) — optional; file store fallback included
- Vercel-style AI agent: OpenAI function-calling when `OPENAI_API_KEY` is set,
  deterministic local pipeline otherwise (both query the same verified data)
- Solana Devnet + USDC (direct transfer + on-chain verification, no contract)

## Getting started

```bash
cp .env.example .env.local
# fill in keys (all optional for the demo), then:
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in a browser.

No keys needed for the demo: businesses come from
[`businesses.json`](/Users/willpark/Desktop/hackathon/solana-busan-2026/localproof/lib/data/businesses.json),
bookings/payments persist to `.data/store.json`, and the AI uses the local
pipeline. Add `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (after applying
`supabase/schema.sql` + `supabase/seed.sql`) to switch storage to Postgres,
and `OPENAI_API_KEY` to switch the agent to GPT-4o-mini function-calling.

The UI is fully translated (EN/한국어/日本語/中文) via the header switcher;
AI answers follow the language you ask in.

## Demo script (5 minutes)

1. **Search** — `/search`: ask “seafood with an English menu near
   Gwangalli for 2 people”. AI answers only from verified data.
2. **Detail** — open a result: menus, facts, sources, verification date.
3. **Book** — “Make reservation”, fill the form → status PENDING.
4. **Merchant** — `/merchant/login` (any code) → Confirm the booking.
5. **Pay** — “My Trips” → “Pay deposit”: connect Phantom on devnet
   (test USDC from the [Circle faucet](https://faucet.circle.com)) or scan
   the Solana Pay QR with a phone wallet → booking turns PAID only after
   on-chain verification.

## Agent gateway demo (v2: MCP + x402)

External agents connect over Streamable HTTP at `/api/mcp`
(9 tools: search, details, verified-data, demo buy, deposit, menu,
availability, booking, status). Paid data uses x402 v2 exact-USDC on Solana devnet:

```bash
# 1. Drive the MCP gateway (search → book → cancel)
BASE=http://localhost:3000 node scripts/dev-mcp-test.mjs

# 2. Buy verified data: 402 → sign → settled data
BASE=http://localhost:3000 node scripts/dev-x402-test.mjs
```

The x402 scripts pay from the throwaway devnet keypair at
`/tmp/localproof-payer.json` (needs devnet SOL + USDC). API revenue lands
in the LocalProof treasury; merchant deposits stay separate per booking.

Merchant dashboard → Businesses tab edits profiles, tourist attributes,
and menus, generates AI description drafts, and shows per-business agent
usage. See `documents/PROPOSAL_v2.md` for the full v2 spec.

Full test & demo playbook: [`documents/DEMO.md`](/Users/willpark/Desktop/hackathon/solana-busan-2026/localproof/documents/DEMO.md).

## Scripts

- `npm run dev` — dev server
- `npm run build` / `npm run start` — production build & serve
- `npm run lint` — ESLint
- `npm run typecheck` — `tsc --noEmit`
- `node scripts/export-seed.mjs` — regenerate `supabase/seed.sql` from the JSON seed
- `node scripts/sync-redtable.mjs` — one-time RedTable import for verified-data cross-checks (needs `VERIFY_DATA_API_KEY`; `--dry-run` previews without writes)

See `PROPOSAL.md` for the full product spec.
