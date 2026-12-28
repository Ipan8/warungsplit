# WarungSplit 🍜

**Split a warung group-meal bill without trusting anyone to hold the money — escrowed by the Stellar protocol itself.**

In Indonesia, friends eating together at a warung split the bill (*patungan*): one person
fronts the money, everyone else pays their share back. Today that runs on trust, screenshots,
and "I'll transfer tonight" (they won't). WarungSplit replaces trust with a native Stellar
primitive: **claimable balances with time predicates**. No Soroban contract, no custodian,
no backend holding funds.

## How it works

1. The organizer announces the split and a deadline — e.g. "50 XLM total, 4 people,
   12.5 XLM each, I collect by 21:00".
2. Each friend locks their share as a claimable balance with **two claimants**:
   - the **organizer**, who may claim **before** the deadline
     (predicate: `beforeAbsoluteTime(deadline)`), and
   - **the friend themself**, who may reclaim **after** the deadline
     (predicate: `not(beforeAbsoluteTime(deadline))`).
3. The organizer claims every share before the deadline (~5s finality, fraction-of-a-cent fees).
4. Any share the organizer never claims becomes reclaimable by its owner after the deadline —
   an **automatic refund enforced by the protocol**, not by the organizer's goodwill.

The same pattern fits arisan (rotating savings groups), class-trip collections, and any
"everyone chips in by Friday" pool where the collector might flake.

## Proof it runs (Stellar testnet, 27 Dec 2026)

Real transactions, verified successful on Horizon
(`https://horizon-testnet.stellar.org/transactions/<hash>`):

| Step | Tx hash |
|---|---|
| A locks her 12.5 XLM share | [`72aaf340…dfec7`](https://stellar.expert/explorer/testnet/tx/72aaf340ba6df08e0c069bb2bc40c83996f6ba67a9958728ff67e3561b0dfec7) |
| Organizer claims A's share before deadline | [`7e05cd16…9bbd`](https://stellar.expert/explorer/testnet/tx/7e05cd160d35f70d864c46ba1f7f0e68e2e13e77dd2bf0dbf6f691ef9e799bbd) |
| B locks his 12.5 XLM share (30s deadline) | [`b198f559…a10b`](https://stellar.expert/explorer/testnet/tx/b198f5590fe87cfdffc2b2fd5c531f88426771218e29b12f0fd6a1a81e3aa10b) |
| B reclaims his share after expiry (auto-refund) | [`e42323f1…24ca`](https://stellar.expert/explorer/testnet/tx/e42323f159b6166c83f5560337153ce07e9af1ada5f4958ecf41fc86d5e824ca) |

Claimable balance IDs: A `00000000bba2a8f8…2874de`, B `00000000258341dc…3205cc3a`
(full values in `proof-result.json`, regenerated on every proof run).
Balances moved exactly as expected: organizer 10,000 → 10,012.49999 XLM after claiming;
B 9,987.49999 → 9,999.99998 XLM after reclaiming (12.5 minus the 0.00001 XLM fee each).

## Run it yourself

Requires Node 18+. No API keys, no funded wallet — the proof script creates fresh
throwaway testnet accounts and funds them via Friendbot.

```bash
npm install
npm run proof     # end-to-end testnet proof (~1 min; waits out a 30s deadline)
npm run serve     # demo page at http://localhost:4173
```

`npm run proof` prints every tx hash, verifies each one against Horizon before
reporting it, and writes `proof-result.json`. The demo page is a split calculator +
how-it-works + live Horizon verification of the proof transactions above.

## What's real, what's not (honest list)

**Real:** the full escrow flow on Stellar testnet — lock, collect-before-deadline,
reclaim-after-expiry — with protocol-enforced predicates and Horizon-verified tx hashes.
Re-runnable from zero by anyone with the commands above.

**Not built yet:**
- Wallet-connect in the web page (the CLI is the working core; the page is calculator +
  explainer + live proof checker). Freighter integration is the obvious next step.
- Mainnet / real-money use, IDR stablecoin asset support (native XLM only today),
  QR-code split invites, notifications, and multi-share batch claiming.
- Accounts in the proof are throwaway Friendbot accounts, not real users. There are
  no users yet — this is a hackathon build proving the mechanism.

## Why claimable balances (and not a contract)?

The escrow rule "collector before T, owner after T" is exactly what claimable-balance
predicates express natively. Using the protocol primitive means no contract to audit,
no deployment, and refunds that work even if WarungSplit's servers disappear — the
friend's reclaim path lives on-chain, not in our app.

## License

MIT
